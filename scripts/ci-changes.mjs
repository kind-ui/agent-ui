#!/usr/bin/env node
// Maps a diff to the CI jobs it needs: `code` (check:fast, check:packed), `browser` (browser tests) and `docs`
// (the docs build). Fails open: a diff it can't read, `--all`, or a change to CI itself runs everything.
// `release` says the diff changes the package's version, which only a release (version) PR does; CI then runs the
// full browser suite. It fails closed: a version it can't read isn't a release.
//
//   node scripts/ci-changes.mjs              HEAD^1..HEAD: a pull request's merge commit, or a push to main.
//   node scripts/ci-changes.mjs main HEAD    Any `git diff` range.
//   node scripts/ci-changes.mjs --all        Everything.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ci = [/^\.github\//, /^scripts\/ci-changes\.mjs$/];
const lockfile = /^package(-lock)?\.json$/;
const browser = [
  /^packages\/agent-ui\/(package\.json$|src\/|tests\/fixtures\/)/,
  /^tests\/browser\//,
  /^playwright\.config\.mjs$/,
  /^registry\/layers\//,
  /^scripts\/affected-specs\.mjs$/,
  lockfile,
];
const docs = [
  /^apps\/docs\//,
  /^(?!\.agents\/|\.claude\/|docs\/superpowers\/).*\.mdx?$/,
  /^scripts\/(check-docs\.mjs|tests\/docs\.test\.mjs)$/,
  lockfile,
];
// Prose and docs content no code check reads; everything else, unknown files included, runs the code checks.
const prose = [
  /^(docs|\.agents|\.claude|\.vscode|\.changeset)\//,
  /^apps\/docs\/(content|public)\//,
  /^[^/]+\.md$/,
  /^LICENSE$/,
];

const all = { code: true, browser: true, docs: true };
const manifest = "packages/agent-ui/package.json";

export function isRelease(before, after) {
  return typeof before === "string" && typeof after === "string" && before !== after;
}

export function classify(files) {
  const browserFiles = files.filter((file) => !/\.mdx?$/.test(file));
  if (browserFiles.some((file) => ci.some((pattern) => pattern.test(file)))) return { ...all };
  const matches = (patterns) => files.some((file) => patterns.some((pattern) => pattern.test(file)));
  return {
    code: files.some((file) => !prose.some((pattern) => pattern.test(file))),
    browser: browserFiles.some((file) => browser.some((pattern) => pattern.test(file))),
    docs: matches(docs),
  };
}

function changedFiles(range) {
  try {
    return execFileSync("git", ["diff", "--name-only", ...range], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    })
      .split("\n")
      .filter(Boolean);
  } catch (error) {
    console.error(
      `Can't diff ${range.join("..")}, so everything runs: ${error.stderr?.trim() || error.message}`,
    );
    return undefined;
  }
}

function versionAt(ref) {
  try {
    const text = execFileSync("git", ["show", `${ref}:${manifest}`], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return JSON.parse(text).version;
  } catch {
    return undefined;
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const range = args.length ? args : ["HEAD^1", "HEAD"];
  const files = args.includes("--all") ? undefined : changedFiles(range);
  if (files)
    console.error(`Changed files (${files.length}):\n${files.map((file) => `  ${file}`).join("\n")}`);
  const release = !!files && isRelease(...range.map(versionAt));
  if (release)
    console.error(`${manifest} changes its version: a release PR, so the full browser suite runs.`);
  const result = { ...(files && !release ? classify(files) : all), release };
  const lines = Object.entries(result).map(([key, value]) => `${key}=${value}`);
  console.log(lines.join("\n"));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
}
