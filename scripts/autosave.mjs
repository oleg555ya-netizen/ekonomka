#!/usr/bin/env node
/**
 * Idempotent local save for Ekonomka.
 * Commit safe code/test changes, push the current branch, write a Desktop
 * snapshot with a full git bundle, then keep the newest N snapshots.
 * Does not stop the preview on port 8080 and never force-pushes.
 */
import { execFileSync, execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const keep = Math.max(1, Number(process.env.EKONOMKA_SNAPSHOT_KEEP || 5) || 5);
const desktop = path.join(os.homedir(), "Desktop");
const snapshotsRoot = path.join(desktop, "ekonomka-snapshots");
const skipCommit = new Set([".env", ".env.local"]);
const skipCopy = new Set([
  "node_modules",
  ".git",
  ".vercel",
  "dist",
  ".tanstack",
  ".output",
  "coverage",
  ".artifacts",
]);

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...options,
  }).trim();
}

function git(args) {
  return run("git", args);
}

function stamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function isSecretPath(file) {
  const base = path.basename(file);
  if (skipCommit.has(base) || base.startsWith(".env")) return true;
  return /(^|[\\/])(node_modules|\.git)([\\/]|$)/.test(file);
}

function isPhotoPath(file) {
  return file === "Фото" || file.startsWith("Фото/") || file.startsWith("Фото\\");
}

function porcelain() {
  return git(["status", "--porcelain", "-uall"])
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .filter(Boolean)
    .map((line) => ({
      code: line.slice(0, 2),
      file: line.slice(3).replace(/^"+|"+$/g, ""),
    }));
}

function safeChanges() {
  return porcelain().filter((entry) => !isSecretPath(entry.file) && !isPhotoPath(entry.file) && !entry.file.endsWith(".bundle"));
}

function commitIfNeeded() {
  const changes = safeChanges();
  if (!changes.length) return { committed: false, files: [] };
  for (const entry of changes) {
    if (entry.code === "??" || entry.code.includes("D") || entry.code.includes("M") || entry.code.includes("A") || entry.code.includes("R")) {
      git(["add", "--", entry.file]);
    }
  }
  const staged = git(["diff", "--cached", "--name-only"]);
  if (!staged) return { committed: false, files: [] };
  const blocked = staged.split(/\r?\n/).filter((file) => isSecretPath(file) || isPhotoPath(file) || file.endsWith(".bundle"));
  if (blocked.length) {
    git(["reset", "-q", "HEAD", "--", ...blocked]);
  }
  const ready = git(["diff", "--cached", "--name-only"]);
  if (!ready) return { committed: false, files: [] };
  git(["commit", "-m", "chore: autosave Ekonomka working tree"]);
  return { committed: true, files: ready.split(/\r?\n/).filter(Boolean) };
}

function copyProject(target) {
  mkdirSync(target, { recursive: true });
  for (const name of readdirSync(root)) {
    if (skipCopy.has(name) || name.startsWith(".env")) continue;
    const from = path.join(root, name);
    const to = path.join(target, name);
    cpSync(from, to, {
      recursive: true,
      filter: (source) => {
        const base = path.basename(source);
        return !skipCopy.has(base) && !base.startsWith(".env") && base !== "node_modules";
      },
    });
  }
}

function walkFiles(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) walkFiles(full, acc);
    else acc.push(full);
  }
  return acc;
}

function sha256(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function rotateSnapshots() {
  if (!existsSync(snapshotsRoot)) return [];
  const dirs = readdirSync(snapshotsRoot)
    .map((name) => path.join(snapshotsRoot, name))
    .filter((full) => statSync(full).isDirectory() && path.basename(full).startsWith("snapshot-"))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  const removed = [];
  for (const dir of dirs.slice(keep)) {
    rmSync(dir, { recursive: true, force: true });
    removed.push(path.basename(dir));
  }
  return removed;
}

function previewAlive() {
  try {
    execSync('node -e "fetch(\'http://127.0.0.1:8080/\').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"', {
      cwd: root,
      stdio: "ignore",
    });
    return true;
  } catch {
    return false;
  }
}

const previewBefore = previewAlive();
const branch = git(["branch", "--show-current"]);
if (!branch) {
  console.error("Detached HEAD: autosave needs a named branch.");
  process.exit(1);
}

const commitResult = commitIfNeeded();
const commit = git(["rev-parse", "HEAD"]);
const short = git(["rev-parse", "--short", "HEAD"]);
const tag = `snapshot-${stamp()}-${short}`;

git(["push", "-u", "origin", "HEAD"]);
git(["tag", "-a", tag, "-m", `Ekonomka snapshot ${short} on ${branch}`]);
git(["push", "origin", tag]);

const folderName = `snapshot-${stamp()}-${short}`;
const snapshotDir = path.join(snapshotsRoot, folderName);
mkdirSync(snapshotDir, { recursive: true });
const bundlePath = path.join(snapshotDir, "ekonomka-all.bundle");
git(["bundle", "create", bundlePath, "--all"]);
git(["bundle", "verify", bundlePath]);
copyProject(path.join(snapshotDir, "My App"));

const files = walkFiles(snapshotDir).filter((file) => !file.endsWith("manifest.json") && !file.endsWith("checksums.sha256"));
const checksums = files
  .map((file) => {
    const rel = path.relative(snapshotDir, file).replaceAll("\\", "/");
    return `${sha256(file)}  ${rel}  ${statSync(file).size}`;
  })
  .sort();
writeFileSync(path.join(snapshotDir, "checksums.sha256"), `${checksums.join("\n")}\n`, "utf8");

const manifest = {
  createdAt: new Date().toISOString(),
  projectPath: root,
  snapshotPath: snapshotDir,
  branch,
  commit,
  commitShort: short,
  tag,
  bundle: "ekonomka-all.bundle",
  bundleBytes: statSync(bundlePath).size,
  keep,
  excludedFromCopy: [...skipCopy],
  committedNow: commitResult.committed,
  committedFiles: commitResult.files,
  previewPort8080: previewAlive(),
  fileCount: files.length,
};
writeFileSync(path.join(snapshotDir, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
writeFileSync(path.join(snapshotsRoot, "latest.json"), `${JSON.stringify({ snapshotPath: snapshotDir, ...manifest }, null, 2)}\n`, "utf8");

const removed = rotateSnapshots();
const previewAfter = previewAlive();
if (previewBefore && !previewAfter) {
  console.error("Preview on port 8080 stopped during autosave.");
  process.exit(1);
}

console.log(`branch ${branch}`);
console.log(`commit ${short}`);
console.log(`tag ${tag}`);
console.log(`snapshot ${snapshotDir}`);
console.log(`bundle ${bundlePath}`);
console.log(`preview8080 ${previewAfter ? "up" : "down"}`);
console.log(`rotated ${removed.length ? removed.join(", ") : "none"}`);
