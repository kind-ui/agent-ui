import { execFile, execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { closeSync, openSync, realpathSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const cli = fileURLToPath(import.meta.resolve("@playwright/test/cli"));
const reporter = fileURLToPath(new URL("./browser-count-reporter.mjs", import.meta.url));
const limit = 250;
const args = process.argv.slice(2);
const separator = args.indexOf("--");
const options = args.slice(0, separator === -1 ? args.length : separator);
const positional = args.slice(options.length);
const override = "KIND_BROWSER_UNGUARDED=1";

let child;
let interrupted;
const interrupt = (signal) => {
  interrupted = signal;
  child?.kill(signal);
};

async function run(testArgs) {
  child = spawn(process.execPath, [cli, "test", ...testArgs], { stdio: "inherit" });
  const [code, signal] = await once(child, "close");
  return code ?? (signal === "SIGINT" ? 130 : signal === "SIGTERM" ? 143 : 1);
}

async function main() {
  if (process.env.CI || process.env.KIND_BROWSER_UNGUARDED === "1") return run(args);

  // Reuse the pinned CLI's parser: a token such as --list may be the value of --grep.
  const { program } = createRequire(cli)("playwright/lib/program");
  let parsed;
  program.commands
    .find((command) => command.name() === "test")
    .action((_files, opts) => {
      parsed = opts;
    });
  program.parse(["test", ...args], { from: "user" });
  if (process.env.PWTEST_WATCH || parsed.ui || parsed.uiHost || parsed.uiPort) {
    throw new Error(`Playwright UI and watch mode can change the selection after launch. Use ${override}.`);
  }
  if (parsed.list) return run(args);

  const commonDir = realpathSync(
    execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
      encoding: "utf8",
    }).trim(),
  );
  const lock = join(commonDir, "kind-browser.lock");
  let fd;
  try {
    fd = openSync(lock, "wx", 0o600);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    throw new Error(`Another local browser run holds ${lock}. See .github/CI.md for stale lock recovery.`);
  }

  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);
  try {
    writeFileSync(fd, `${process.pid}\n${process.cwd()}\n`);
    // Listing ignores focus when sharding; reject .only rather than count the wrong shard.
    const guardedOptions = ["--workers=2", "--forbid-only"];
    const discovery = promisify(execFile)(
      process.execPath,
      [
        cli,
        "test",
        ...guardedOptions,
        ...options,
        "--list",
        `--reporter=${reporter}`,
        "--add-reporter=null",
        ...positional,
      ],
      { timeout: 60_000 },
    );
    child = discovery.child;
    const { stdout, stderr } = await discovery;
    if (stderr) process.stderr.write(stderr);
    if (interrupted) return interrupted === "SIGINT" ? 130 : 143;
    const listed = stdout.match(/^KIND_BROWSER_TEST_COUNT=(\d+)$/m);
    if (!listed) throw new Error("Playwright discovery did not report a test count.");
    const count = Number(listed[1]);
    if (count > limit) {
      throw new Error(
        `Playwright selected ${count} tests; the local limit is ${limit}. Narrow the selection or use ${override} intentionally.`,
      );
    }
    return await run([...guardedOptions, ...args]);
  } finally {
    closeSync(fd);
    unlinkSync(lock);
    process.off("SIGINT", interrupt);
    process.off("SIGTERM", interrupt);
  }
}

try {
  process.exitCode = await main();
} catch (error) {
  if (!interrupted) console.error(error.stderr?.trim() || error.message);
  process.exitCode = interrupted === "SIGINT" ? 130 : interrupted === "SIGTERM" ? 143 : 1;
}
