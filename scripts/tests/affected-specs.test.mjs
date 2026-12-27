import assert from "node:assert/strict";
import { test } from "node:test";
import { affectedSpecs, ciPlan, importsOf, MAX_TESTS, SMOKE } from "../affected-specs.mjs";

const spec = (name) => `tests/browser/wave-1/${name}.spec.ts`;

test("docs and tooling reach no spec", () =>
  assert.deepEqual(
    affectedSpecs([
      "docs/superpowers/plans/x.md",
      "apps/docs/content/docs/index.mdx",
      "scripts/check-size.mjs",
    ]),
    [],
  ));

test("code no fixture loads reaches no spec", () =>
  assert.deepEqual(affectedSpecs(["packages/agent-ui/src/adapters/ai-sdk/parts.ts"]), []));

test("a file a fixture imports with a query reaches its specs", () =>
  assert.ok(
    affectedSpecs(["packages/agent-ui/tests/core/fixtures/long-answer.md"]).includes(spec("markdown")),
  ));

test("a spec reaches itself", () => assert.deepEqual(affectedSpecs([spec("motion")]), [spec("motion")]));

test("a component reaches the specs whose fixtures render it", () => {
  const specs = affectedSpecs(["packages/agent-ui/src/core/uploader/uploader.ts"]);
  assert.ok(specs.includes(spec("uploader")) && specs.includes(spec("agent")));
  assert.ok(!specs.includes(spec("step")));
});

test("a component stylesheet reaches its component's specs", () =>
  assert.ok(affectedSpecs(["packages/agent-ui/src/styles/step.css"]).includes(spec("step"))));

test("a file of unknown reach runs every spec", () => {
  assert.equal(affectedSpecs(["package-lock.json"]), "all");
  assert.equal(affectedSpecs(["packages/agent-ui/src/styles/agent-ui.css"]), "all");
  assert.equal(affectedSpecs(["packages/agent-ui/tests/fixtures/react/main.tsx"]), "all");
});

test("a Svelte file's script imports are followed", () => {
  const imports = importsOf("scripts/tests/fixtures/affected-specs/Part.svelte");
  assert.ok(imports.includes("scripts/tests/fixtures/affected-specs/helper.ts"));
  assert.ok(imports.includes("packages/agent-ui/src/core/step/index.ts"));
});

test("a framework fixture case reaches the specs that load it", () => {
  const svelteCase = "packages/agent-ui/tests/fixtures/svelte/cases/step.svelte";
  const graph = {
    dependents: new Map([[svelteCase, new Set()]]),
    specs: new Map([[spec("step"), new Set(["step"])]]),
  };
  assert.deepEqual(affectedSpecs([svelteCase], graph, { svelte: { specs: [] } }), [spec("step")]);
});

test("a layer manifest reaches the specs it lists", () => {
  const listed = { vue: { specs: ["parity.spec.ts", "wave-1/step.spec.ts"] } };
  assert.deepEqual(affectedSpecs(["registry/layers/vue.mjs"], undefined, listed), [
    "tests/browser/parity.spec.ts",
    spec("step"),
  ]);
});

test("a layer fixture case reaches the root specs its manifest lists", () => {
  const vueCase = "packages/agent-ui/tests/fixtures/vue/cases/step.ts";
  const graph = { dependents: new Map([[vueCase, new Set()]]), specs: new Map() };
  const listed = { vue: { specs: ["parity.spec.ts"] }, svelte: { specs: ["hydration.spec.ts"] } };
  assert.deepEqual(affectedSpecs([vueCase], graph, listed), ["tests/browser/parity.spec.ts"]);
});

test("CI runs the smoke set for a change of unknown reach", () => {
  const plan = ciPlan("all", () => assert.fail("nothing to count"));
  assert.equal(plan.mode, "smoke");
  assert.deepEqual(
    plan.jobs
      .filter((job) => job.specs === SMOKE.join(" "))
      .map(({ layer, shard, of }) => [layer, shard, of]),
    ["react", "react-strict", "web", "vue", "svelte", "solid"].map((layer) => [layer, 1, 1]),
  );
  const waveGrep = new RegExp(plan.jobs[0].grep);
  assert.match("wave-1-react wave-1/message.spec.ts writes its role and status", waveGrep);
  assert.doesNotMatch("wave-1-react wave-1/composer.spec.ts writes its role and status", waveGrep);
  assert.doesNotMatch(
    "wave-1-react wave-1/message.spec.ts when the server reconnects, writes its role and status",
    waveGrep,
  );
  const rootJobs = plan.jobs.filter((job) => job.project === "root-*");
  assert.deepEqual(
    rootJobs.map((job) => job.layer),
    ["vue-root", "svelte-root", "solid-root"],
  );
  for (const job of rootJobs) {
    assert.equal(job.specs, "tests/browser/parity.spec.ts tests/browser/hydration.spec.ts");
    assert.match(`${job.layers}: composer ?c=composer&case=shell`, new RegExp(job.grep));
    assert.match(`${job.layers}: composer /?c=composer&case=shell`, new RegExp(job.grep));
    assert.doesNotMatch(`${job.layers}: composer ?c=composer&case=full`, new RegExp(job.grep));
  }
});

test("CI shards affected tests independently and keeps root projects separate", () => {
  const affected = [spec("step"), "tests/browser/parity.spec.ts"];
  assert.deepEqual(ciPlan(affected, () => ({ react: 151, "react-strict": 150, "vue-root": 20 })).jobs, [
    { layer: "react", layers: "react", project: "wave-*-react", specs: spec("step"), shard: 1, of: 2 },
    { layer: "react", layers: "react", project: "wave-*-react", specs: spec("step"), shard: 2, of: 2 },
    {
      layer: "react-strict",
      layers: "react",
      project: "wave-*-react-strict",
      specs: spec("step"),
      shard: 1,
      of: 1,
    },
    {
      layer: "vue-root",
      layers: "vue",
      project: "root-*",
      specs: "tests/browser/parity.spec.ts",
      shard: 1,
      of: 1,
    },
  ]);
});

test("CI runs the smoke set when one affected wave group exceeds its budget", () =>
  assert.equal(ciPlan([spec("step")], () => ({ solid: MAX_TESTS + 1 })).mode, "smoke"));

test("CI caps affected plans at ten jobs", () => {
  const affected = [spec("step"), "tests/browser/parity.spec.ts"];
  const counts = {
    react: 151,
    "react-strict": 150,
    web: 150,
    vue: 150,
    svelte: 150,
    solid: 150,
    "vue-root": 20,
    "svelte-root": 20,
    "solid-root": 20,
  };
  const atCap = ciPlan(affected, () => counts);
  assert.equal(atCap.mode, "affected");
  assert.equal(atCap.jobs.length, 10);
  const capped = ciPlan(affected, () => ({ ...counts, web: 151 }));
  assert.equal(capped.mode, "smoke");
  assert.equal(capped.jobs.length, 9);
});

test("CI runs root-only changes even when no wave spec is affected", () => {
  const specs = ["tests/browser/hydration.spec.ts"];
  const plan = ciPlan(specs, () => ({ "svelte-root": 20 }));
  assert.equal(plan.mode, "affected");
  assert.deepEqual(
    plan.jobs.map((job) => [job.layer, job.specs]),
    [["svelte-root", "tests/browser/hydration.spec.ts"]],
  );
});

test("CI schedules nothing when no specs are affected", () => {
  assert.deepEqual(
    ciPlan([], () => assert.fail("nothing to count")),
    { mode: "none", jobs: [] },
  );
});

test("a generative UI block reaches the specs of the render files that import its subpath", () => {
  const specs = affectedSpecs(["packages/agent-ui/src/core/genui/blocks/data-table/data-table.ts"]);
  assert.ok(specs.some((each) => each.endsWith("wave-10/data-table.spec.ts")));
});
