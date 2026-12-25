import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { modelSelectorPrimitive } from "@kind-ui/agent-ui/core";

const models = [
  { id: "gpt-5", name: "GPT-5", group: "OpenAI", icon: "openai.svg" },
  { id: "sonnet", name: "Sonnet", group: "Anthropic", description: "Fast" },
  { id: "opus", name: "Opus", group: "Anthropic", icon: "anthropic.svg" },
  { id: "local", name: "Local" },
];

test("flat models keep their group and are found by it", () => {
  const { items } = modelSelectorPrimitive({ models }).get();
  assert.deepEqual(items[1], {
    value: "sonnet",
    label: "Sonnet",
    description: "Fast",
    group: "Anthropic",
    keywords: ["Anthropic"],
  });
  assert.deepEqual(items[3], { value: "local", label: "Local" });
});

test("groups become rows found by their models' names, with the first icon among them", () => {
  const { items } = modelSelectorPrimitive({ models, pages: "groups" }).get();
  assert.deepEqual(
    items.map(({ value, icon, keywords }) => [value, icon, keywords]),
    [
      ["group:OpenAI", "openai.svg", ["GPT-5"]],
      ["group:Anthropic", "anthropic.svg", ["Sonnet", "Fast", "Opus"]],
      ["local", undefined, undefined],
    ],
  );
  assert.deepEqual(items[1].items[0], { value: "sonnet", label: "Sonnet", description: "Fast" });
});

test("an agent chooses any model by id, never a group row", () => {
  const instance = modelSelectorPrimitive({ models, pages: "groups" });
  assert.deepEqual(
    instance.api.getChoices().map(({ value }) => value),
    ["gpt-5", "sonnet", "opus", "local"],
  );
  assert.equal(instance.api.setValue("group:OpenAI"), false);
  assert.equal(instance.api.setValue("opus"), true);
  assert.equal(instance.api.name(instance.get()), "Model, Opus");
});

// A store holding `saved`, whose writes throw when `broken`, like a full quota.
const storeOf = (saved, broken = false) => {
  let value = saved;
  return {
    get: () => value,
    set: (next) => {
      if (broken) throw new Error("quota");
      value = next;
    },
    remove: () => {},
    subscribe: () => () => {},
  };
};

test("a store holding anything but lists of ids counts as empty, and one that throws keeps the lists in memory", () => {
  for (const saved of ["not json", "[1]", '{"favorites":"gpt-5","recents":{}}']) {
    const instance = modelSelectorPrimitive({ models, storage: storeOf(saved) });
    instance.api.bindLists()();
    assert.deepEqual(instance.get().favorites, [], saved);
  }
  const instance = modelSelectorPrimitive({
    models,
    storage: storeOf(null, true),
    defaultFavorites: ["opus"],
  });
  const unbind = instance.api.bindLists();
  assert.equal(instance.api.pin("sonnet"), true);
  assert.deepEqual(instance.api.getFavorites(), ["opus", "sonnet"]);
  unbind();
});

// A store that counts writes and reports changes another page makes.
const sharedStore = (saved) => {
  let value = saved;
  let listener;
  const store = {
    writes: 0,
    get: () => value,
    set: (next) => {
      store.writes++;
      value = next;
      listener?.();
    },
    remove: () => {},
    subscribe: (heard) => {
      listener = heard;
      return () => {
        listener = undefined;
      };
    },
    change: (next) => {
      value = next;
      listener?.();
    },
  };
  return store;
};

test("restoring never writes back, and a swapped store replaces the lists", () => {
  const first = sharedStore('{"favorites":["opus"],"recents":["gpt-5"]}');
  const instance = modelSelectorPrimitive({ models, storage: first });
  const unbind = instance.api.bindLists();
  first.change('{"favorites":["sonnet"],"recents":[]}');
  assert.deepEqual(instance.get().favorites, ["sonnet"]);
  assert.equal(first.writes, 0);
  const empty = sharedStore(null);
  instance.setOptions({ models, storage: empty });
  assert.deepEqual([instance.get().favorites, instance.get().recents], [[], []]);
  assert.equal(empty.writes, 0);
  unbind();
});

const rows = (instance) =>
  instance.api
    .commandState(instance.get())
    .pages[0].sections.map(({ label, rows }) => [label, rows.map(({ value }) => value)]);

test("choosing the chosen model puts it first among the recent ones, each listed once", () => {
  const instance = modelSelectorPrimitive({ models, value: "opus", defaultRecents: ["gpt-5", "gpt-5"] });
  assert.deepEqual(rows(instance)[0], ["Recent", ["gpt-5"]]);
  assert.equal(instance.api.setValue("opus"), true);
  assert.deepEqual(instance.get().recents, ["opus", "gpt-5"]);
});

test("pins of models that left the list don't open the Favorites tab", () => {
  const instance = modelSelectorPrimitive({ models, providerRail: true, defaultFavorites: ["retired"] });
  instance.api.setOpen(true);
  assert.equal(instance.get().tab, "all");
});

test("a list past 100 models keeps your own rows' props, and gives the virtualized rows every model", () => {
  const many = Array.from({ length: 101 }, (_, index) => ({ id: `m${index}`, name: `Model ${index}` }));
  const instance = modelSelectorPrimitive({ models: many });
  const state = instance.api.commandState(instance.get());
  assert.equal(state.props.items, undefined);
  assert.equal(state.virtual.props.items[0].items.length, 101);
});

test("a row's pin state is kept for its list only, so a replaced catalog isn't held", () => {
  const instance = modelSelectorPrimitive({ models, defaultFavorites: [] });
  const pin = () => instance.api.pinState(instance.get(), "i:opus");
  const first = pin();
  assert.equal(pin(), first);
  instance.setOptions({ models: [...models], defaultFavorites: [] });
  assert.notEqual(pin(), first);
});

test("`recents` is checked as a controlled value in development, as `favorites` is", () => {
  const script = `
import { modelSelectorPrimitive } from "@kind-ui/agent-ui/core";
const warned = [];
console.warn = (message) => warned.push(String(message));
for (const key of ["favorites", "recents"]) {
  const instance = modelSelectorPrimitive({ [key]: [] });
  instance.setOptions({});
}
process.stdout.write(JSON.stringify(warned));`;
  const output = execFileSync(
    process.execPath,
    ["--conditions=development", "--input-type=module", "-e", script],
    { cwd: import.meta.dirname, encoding: "utf8" },
  );
  assert.deepEqual(
    JSON.parse(output).map((message) => message.match(/stopped controlling `(\w+)`/)?.[1]),
    ["favorites", "recents"],
  );
});
