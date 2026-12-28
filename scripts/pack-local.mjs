import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const source = resolve(process.argv[2] ?? fileURLToPath(new URL("../packages/agent-ui", import.meta.url)));
const destination = resolve(process.argv[3] ?? "artifacts/local-pack");
const temp = mkdtempSync(join(tmpdir(), "agent-ui-local-pack-"));
const pack = (cwd, dest, flags = []) =>
  JSON.parse(
    execFileSync("npm", ["pack", "--json", "--pack-destination", dest, ...flags], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    }),
  )[0];

try {
  const { filename, shasum } = pack(source, temp);
  execFileSync("tar", ["-xf", join(temp, filename), "-C", temp]);
  const stage = join(temp, "package");
  const manifest = join(stage, "package.json");
  const pkg = JSON.parse(readFileSync(manifest, "utf8"));
  pkg.version = `${pkg.version.split(/[-+]/)[0]}-local.${shasum.slice(0, 12)}a`;
  writeFileSync(manifest, `${JSON.stringify(pkg, null, 2)}\n`);
  mkdirSync(destination, { recursive: true });
  const packed = pack(stage, destination, ["--ignore-scripts"]);
  console.log(join(destination, packed.filename));
} finally {
  rmSync(temp, { recursive: true, force: true });
}
