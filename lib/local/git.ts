import "server-only";
import { execFile } from "node:child_process";
import { readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { CommitRecord } from "../types";

const exec = promisify(execFile);

async function git(args: string[], options: { cwd?: string; input?: string } = {}) {
  const child = exec("git", args, {
    cwd: options.cwd,
    maxBuffer: 512 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  });
  if (options.input !== undefined) {
    child.child.stdin?.end(options.input);
  }
  const { stdout } = await child;
  return stdout;
}

export async function gitConfig(key: string): Promise<string | undefined> {
  try {
    return (await git(["config", "--global", "--get", key])).trim() || undefined;
  } catch {
    return undefined;
  }
}

export type GitCredential = { username?: string; password: string };

/**
 * Asks git's configured credential helper (e.g. macOS Keychain) for the
 * bitbucket.org login that `git push` already uses. The secret stays in this
 * process's memory and is never written to disk, logged or sent to the browser.
 */
export async function readGitCredential(username?: string): Promise<GitCredential | null> {
  const lines = ["protocol=https", "host=bitbucket.org"];
  if (username) lines.push(`username=${username}`);
  const input = `${lines.join("\n")}\n\n`;
  try {
    const out = await git(["credential", "fill"], { input });
    const fields = new Map<string, string>();
    for (const line of out.split("\n")) {
      const i = line.indexOf("=");
      if (i > 0) fields.set(line.slice(0, i), line.slice(i + 1));
    }
    const password = fields.get("password");
    return password ? { username: fields.get("username"), password } : null;
  } catch {
    return null;
  }
}

export type LocalClone = {
  dir: string;
  /** "workspace/slug" */
  repo: string;
  /** The username embedded in an https remote, if any. */
  remoteUser?: string;
  lastFetched?: Date;
};

/** Parses a Bitbucket remote URL (https or ssh) into "workspace/slug". */
export function parseBitbucketRemote(url: string): { repo: string; user?: string } | null {
  const m =
    url.match(/^https?:\/\/(?:([^@/:]+)(?::[^@]*)?@)?bitbucket\.org\/([^/]+)\/([^/]+)/i) ??
    url.match(/^(?:ssh:\/\/)?git@bitbucket\.org[:/]([^/]+)\/([^/]+)/i);
  if (!m) return null;
  const [user, ws, slug] = m.length === 4 ? [m[1], m[2], m[3]] : [undefined, m[1], m[2]];
  return { repo: `${ws}/${slug.replace(/\.git$/, "")}`.toLowerCase(), user };
}

const SKIP_DIRS = new Set(["node_modules", ".next", "dist", "build", "vendor", "Library", ".Trash"]);

async function findGitDirs(root: string, depth: number, found: string[]) {
  let entries;
  try {
    entries = await readdir(root, { withFileTypes: true });
  } catch {
    return;
  }
  if (entries.some((e) => e.name === ".git")) {
    found.push(root);
    return;
  }
  if (depth === 0) return;
  await Promise.all(
    entries
      .filter((e) => e.isDirectory() && !e.name.startsWith(".") && !SKIP_DIRS.has(e.name))
      .map((e) => findGitDirs(path.join(/*turbopackIgnore: true*/ root, e.name), depth - 1, found)),
  );
}

export function defaultScanRoots(): string[] {
  if (process.env.LOCAL_SCAN_DIRS) {
    return process.env.LOCAL_SCAN_DIRS.split(":").filter(Boolean);
  }
  const home = homedir();
  return [
    path.dirname(/*turbopackIgnore: true*/ process.cwd()), // siblings of this project
    ...["code", "Code", "projects", "Projects", "dev", "src", "Developer", "work", "repos"].map((d) =>
      path.join(/*turbopackIgnore: true*/ home, d),
    ),
  ];
}

export async function findBitbucketClones(roots: string[]): Promise<LocalClone[]> {
  const dirs: string[] = [];
  await Promise.all(roots.map((r) => findGitDirs(r, 4, dirs)));
  const clones = await Promise.all(
    [...new Set(dirs)].map(async (dir): Promise<LocalClone | null> => {
      try {
        const remotes = (await git(["remote", "-v"], { cwd: dir })).split("\n");
        for (const line of remotes) {
          const parsed = parseBitbucketRemote(line.split(/\s+/)[1] ?? "");
          if (parsed) {
            const fetched = await stat(path.join(dir, ".git", "FETCH_HEAD")).catch(() => null);
            return { dir, repo: parsed.repo, remoteUser: parsed.user, lastFetched: fetched?.mtime };
          }
        }
      } catch {}
      return null;
    }),
  );
  return clones.filter((c): c is LocalClone => c !== null);
}

export async function fetchClone(clone: LocalClone): Promise<boolean> {
  try {
    await git(["fetch", "--all", "--quiet", "--no-recurse-submodules"], { cwd: clone.dir });
    return true;
  } catch {
    return false;
  }
}

/** Lock files and build output inflate line counts without saying much. */
const IGNORED_PATHS =
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|composer\.lock|Gemfile\.lock|poetry\.lock|go\.sum|Cargo\.lock)$|(^|\/)(dist|build|vendor|node_modules|coverage)\/|\.min\.(js|css)$|\.map$/;

const LANGUAGES: Record<string, string> = {
  ts: "TypeScript", tsx: "TypeScript", js: "JavaScript", jsx: "JavaScript", mjs: "JavaScript",
  cjs: "JavaScript", py: "Python", go: "Go", rs: "Rust", java: "Java", kt: "Kotlin",
  swift: "Swift", rb: "Ruby", php: "PHP", cs: "C#", cpp: "C++", cc: "C++", c: "C", h: "C",
  scala: "Scala", dart: "Dart", ex: "Elixir", exs: "Elixir", vue: "Vue", svelte: "Svelte",
  css: "CSS", scss: "CSS", sass: "CSS", html: "HTML", sql: "SQL", sh: "Shell", proto: "Protobuf",
  tf: "Terraform",
};

export function languageForPath(file: string): string | undefined {
  return LANGUAGES[file.split(".").pop()?.toLowerCase() ?? ""];
}

export type LocalScan = {
  commits: CommitRecord[];
  /** Lines changed per language, per repo, to infer a repo's main language. */
  languageLines: Map<string, Map<string, number>>;
};

const RECORD = "\x1e";
const FIELD = "\x1f";

/** Reads my non-merge commits for the year from a clone, with line stats. */
export async function scanClone(clone: LocalClone, year: number, emails: Set<string>): Promise<LocalScan> {
  const out = await git(
    [
      "log",
      "--all",
      "--no-merges",
      "--no-renames",
      `--since=${year - 1}-12-25`,
      `--until=${year + 1}-01-07`,
      `--format=${RECORD}%H${FIELD}%aI${FIELD}%ae${FIELD}%s`,
      "--numstat",
    ],
    { cwd: clone.dir },
  );

  const commits: CommitRecord[] = [];
  const languageLines = new Map<string, number>();
  for (const record of out.split(RECORD).slice(1)) {
    const [header, ...statLines] = record.split("\n");
    const [hash, date, email, subject] = header.split(FIELD);
    if (!emails.has(email.toLowerCase())) continue;
    let additions = 0;
    let deletions = 0;
    for (const line of statLines) {
      const [a, d, file] = line.split("\t");
      if (!file || a === "-" || IGNORED_PATHS.test(file)) continue;
      additions += Number(a);
      deletions += Number(d);
      const language = languageForPath(file);
      if (language) languageLines.set(language, (languageLines.get(language) ?? 0) + Number(a) + Number(d));
    }
    commits.push({ hash, date, subject, repo: clone.repo, additions, deletions });
  }
  return { commits, languageLines: new Map([[clone.repo, languageLines]]) };
}
