import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { parse } from "yaml";
import { findCollisions } from "../check-registry-namespace.mjs";
import { batches, expand } from "../run-checks.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const workflowDir = ".github/workflows";
const workflows = Object.fromEntries(
  readdirSync(new URL(`../../${workflowDir}`, import.meta.url)).map((file) => [
    file,
    parse(read(`${workflowDir}/${file}`)),
  ]),
);
const ci = workflows["ci.yml"];
const release = workflows["release.yml"];
const runs = (job) => job.steps.map((step) => step.run ?? "").join("\n");

test("findCollisions flags charts items only", () =>
  assert.deepEqual(
    findCollisions(
      { items: [{ name: "line-chart" }, { name: "composer" }] },
      ["composer"],
      ["composer", "line-chart"],
    ),
    ["line-chart"],
  ));

test("publish job is guarded and uses npm-release", () => {
  assert.match(release.jobs.plan.if, /github\.repository == 'kind-ui\/agent-ui'/);
  assert.deepEqual(release.jobs.publish.needs, ["plan", "validate", "verify"]);
  assert.equal(release.jobs.publish.environment, "npm-release");
  assert.equal(release.jobs.publish.permissions["id-token"], "write");
  assert.match(
    runs(release.jobs.publish),
    /npm publish "\$TARBALL" --ignore-scripts --access public --tag "\$DIST_TAG"/,
  );
  const publishStep = release.jobs.publish.steps.find((step) => step.run?.includes("npm publish"));
  assert.equal(publishStep.env.NODE_AUTH_TOKEN, "${{ secrets.NPM_TOKEN }}");
  assert.match(runs(release.jobs.plan), /private === true/);
});

test("all actions are pinned by SHA", () => {
  const steps = [
    ...Object.values(workflows).flatMap((workflow) =>
      Object.values(workflow.jobs).flatMap((job) => job.steps ?? []),
    ),
    ...readdirSync(new URL("../../.github/actions", import.meta.url)).flatMap(
      (action) => parse(read(`.github/actions/${action}/action.yml`)).runs.steps,
    ),
  ];
  for (const { uses } of steps.filter((step) => step.uses && !step.uses.startsWith("./"))) {
    assert.match(uses, /@[0-9a-f]{40}$/, uses);
  }
});

test("workflows grant least privilege", () => {
  for (const [file, workflow] of Object.entries(workflows)) {
    assert.ok(workflow.permissions, `${file} sets top-level permissions`);
    assert.ok(!Object.values(workflow.permissions).includes("write"), `${file} grants write only per job`);
  }
});

test("ci check job aggregates every job", () => {
  const { check } = ci.jobs;
  assert.match(check.if, /always\(\)/);
  assert.deepEqual(
    [...check.needs].sort(),
    Object.keys(ci.jobs)
      .filter((name) => name !== "check")
      .sort(),
  );
});

test("release validation runs every stage of npm run check but the browser tests, which the release PR's CI runs", () => {
  const { validate, verify } = release.jobs;
  const targets = [...runs(validate).matchAll(/run-checks\.mjs (\S+)/g)].map(([, target]) => target);
  const covered = new Set(targets.flatMap(expand));
  assert.deepEqual(
    expand("check").filter((stage) => !covered.has(stage)),
    ["test:browser"],
  );
  assert.equal(release.jobs.browser, undefined);
  assert.deepEqual(verify.needs, ["plan", "validate"]);
});

test("ci uses the planner's browser matrix, never on a push to main", () => {
  const { changes, plan: planner, browser, full, check } = ci.jobs;
  assert.match(browser.strategy.matrix.include, /fromJSON\(needs\.plan\.outputs\.browser-matrix\)/);
  assert.match(planner.outputs["browser-matrix"], /steps\.browser\.outputs\.matrix/);
  const plan = planner.steps.find((step) => step.id === "browser");
  assert.match(plan.run, /affected-specs\.mjs --ci/);
  assert.match(planner.if, /github\.event_name != 'push'/);
  // Only the browser jobs wait for the planner; the others start once Changes has read the diff.
  for (const name of ["fast", "packed", "docs"])
    assert.deepEqual([ci.jobs[name].needs].flat(), ["changes"], name);
  for (const job of [browser, full]) assert.ok(job.needs.includes("plan"));
  assert.ok(check.needs.includes("plan"));
  assert.equal(
    planner.steps.find((step) => step.uses?.startsWith("actions/checkout")).with["fetch-depth"],
    2,
  );
  for (const job of [browser, full]) {
    const browserTests = job.steps.find((step) => step.run?.includes("test:browser"));
    assert.match(browserTests.env.KIND_LAYERS, /matrix\.layers/);
    assert.match(browserTests.env.KIND_FIXTURE_PROJECT, /matrix\.project/);
    assert.match(browserTests.run, /--project="\$KIND_FIXTURE_PROJECT"/);
  }
  assert.equal(
    changes.steps.find((step) => step.uses === "./.github/actions/setup"),
    undefined,
  );
  const warm = planner.steps.find((step) => step.uses === "./.github/actions/playwright");
  assert.match(warm.if, /steps\.browser\.outputs\.matrix != '\[\]'/);
  assert.ok(ci.concurrency["cancel-in-progress"]);
});

test("ci runs only for main, skips drafts, and nothing runs on a schedule", () => {
  assert.deepEqual(ci.on.pull_request.branches, ["main"]);
  assert.deepEqual(ci.on.push.branches, ["main"]);
  assert.match(ci.jobs.changes.if, /!github\.event\.pull_request\.draft/);
  for (const [name, job] of Object.entries(ci.jobs)) {
    if (name !== "changes" && name !== "check") assert.ok([job.needs].flat().includes("changes"), name);
  }
  for (const [file, workflow] of Object.entries(workflows)) {
    assert.equal(workflow.on.schedule, undefined, `${file} has no schedule`);
  }
});

test("release and version run only by hand", () => {
  for (const file of ["release.yml", "version.yml"]) {
    assert.deepEqual(Object.keys(workflows[file].on), ["workflow_dispatch"], file);
  }
});

test("every job has a timeout of at most 20 minutes in ci", () => {
  for (const [file, workflow] of Object.entries(workflows)) {
    for (const [name, job] of Object.entries(workflow.jobs)) {
      assert.ok(job["timeout-minutes"], `${file} ${name} has a timeout`);
      if (file === "ci.yml") assert.ok(job["timeout-minutes"] <= 20, `${file} ${name}`);
    }
  }
});

test("ci fast job runs the lint stages, and so the UI SDK guard", () => {
  assert.match(runs(ci.jobs.fast), /npm run check:fast/);
  assert.ok(expand("check:fast").includes("lint:guard"));
});

test("each check plan builds the package once before its consumers", () => {
  for (const [target, firstConsumer] of [
    ["check:fast", "typecheck:extra"],
    ["check", "typecheck:extra"],
    ["check:packed", "check:size:run"],
    ["typecheck", "typecheck:extra"],
    ["test:unit", "test:unit:run"],
    ["check:size", "check:size:run"],
    ["dev:docs", "dev:docs:run"],
    ["build:docs", "build:docs:run"],
  ]) {
    const plan = expand(target);
    assert.equal(plan.filter((stage) => stage === "build").length, 1, target);
    assert.ok(plan.indexOf("build") < plan.indexOf(firstConsumer), target);
  }
});

test("check:fast batches only the typechecks after the build, and only with more than one job", () => {
  const plan = expand("check:fast");
  assert.ok(batches(plan).every((batch) => batch.length === 1));
  const parallel = batches(plan, 3).filter((batch) => batch.length > 1);
  assert.deepEqual(parallel, [plan.filter((stage) => stage.startsWith("typecheck:"))]);
  assert.equal(plan.indexOf("build"), plan.indexOf(parallel[0][0]) - 1);
});

test("ci runs the full browser suite on release PRs and manual opt-in runs", () => {
  const { changes, full, report, check } = ci.jobs;
  const fullBrowser = changes.steps.find((step) => step.id === "full-browser");
  assert.deepEqual(
    [
      ci.on.workflow_dispatch.inputs["full-browser"].type,
      ci.on.workflow_dispatch.inputs["full-browser"].default,
    ],
    ["boolean", false],
  );
  assert.match(
    fullBrowser.if,
    /github\.event_name == 'pull_request' && steps\.changes\.outputs\.release == 'true'/,
  );
  assert.match(fullBrowser.if, /github\.event_name == 'workflow_dispatch' && inputs\.full-browser/);
  assert.match(full.if, /needs\.changes\.outputs\.full-browser == 'true'/);
  assert.match(report.if, /needs\.changes\.outputs\.full-browser == 'true'/);
  const shards = full.strategy.matrix.include;
  // Every layer's projects run once: React's and StrictMode's by name, Vue's, Svelte's and Solid's wave and root
  // projects in groups of their own.
  const groups = Map.groupBy(shards, ({ layer }) => layer);
  const projects = [...groups.values()].map(([{ layers, project }]) => `${layers} ${project}`).sort();
  assert.deepEqual(projects, [
    "react wave-*-react",
    "react wave-*-react-strict",
    "solid root-*",
    "solid wave-*",
    "svelte root-*",
    "svelte wave-*",
    "vue root-*",
    "vue wave-*",
    "web *",
  ]);
  for (const [layer, own] of groups) {
    assert.ok(
      own.every(({ layers, project }) => layers === own[0].layers && project === own[0].project),
      layer,
    );
    assert.deepEqual(
      own.map(({ shard }) => shard),
      own.map((_, index) => index + 1),
      layer,
    );
    assert.ok(
      own.every(({ of }) => of === own.length),
      layer,
    );
  }
  assert.ok(check.needs.includes("full") && check.needs.includes("report"));
  const plan = ci.jobs.plan.steps.find((step) => step.id === "browser");
  assert.match(plan.if, /needs\.changes\.outputs\.full-browser != 'true'/);
});
