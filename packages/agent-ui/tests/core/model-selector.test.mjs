import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { modelSelectorKey, modelSelectorPrimitive } from "@kind-ui/agent-ui/core";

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

test("multi-select uses the catalog for the trigger count and each row's selection description", () => {
  const options = { models, multiple: true, label: "Modèles", defaultValue: ["opus", "sonnet"] };
  const instance = modelSelectorPrimitive(options);
  instance.setOptions({
    ...options,
    messages: {
      locale: "fr",
      modelSelector: {
        selectionCount: "{count} modèles choisis",
        selected: "Choisi",
        notSelected: "Non choisi",
      },
    },
  });

  const state = instance.get();
  assert.equal(instance.api.triggerState(state).text, "2 modèles choisis");
  assert.equal(instance.api.name(state), "Modèles, 2 modèles choisis");
  assert.equal(instance.api.itemState(state, "i:opus").row.option["aria-description"], "Choisi");
  assert.equal(instance.api.itemState(state, "i:local").row.option["aria-description"], "Non choisi");
});

test("changing only the selection count text keeps the open model list's rows", () => {
  const options = {
    models,
    multiple: true,
    defaultValue: ["opus", "sonnet"],
    defaultFavorites: ["opus"],
    defaultOpen: true,
  };
  const instance = modelSelectorPrimitive(options);
  const before = instance.api.commandState(instance.get()).pages;

  instance.setOptions({ ...options, labels: { selectionCount: "{count} models" } });
  const state = instance.get();

  assert.equal(instance.api.triggerState(state).text, "2 models");
  assert.equal(instance.api.commandState(state).pages, before);
});

test("multi-select toggles models, reports an array, and leaves the list open", () => {
  const changes = [];
  const instance = modelSelectorPrimitive({
    models,
    multiple: true,
    defaultOpen: true,
    defaultValue: ["opus"],
    onValueChange: (value) => changes.push(value),
  });
  const choose = (value) => instance.api.commandState(instance.get()).props.onAction(`i:${value}`, {});
  choose("sonnet");
  assert.equal(instance.get().open, true);
  for (const key of ["i:opus", "i:sonnet"]) {
    const { chosen, row } = instance.api.itemState(instance.get(), key);
    assert.equal(chosen, true);
    assert.equal(row.option["aria-description"], "Selected");
    assert.equal(row.option["aria-checked"], undefined);
  }
  choose("opus");
  assert.deepEqual(instance.api.getValue(), ["sonnet"]);
  assert.equal(
    instance.api.itemState(instance.get(), "i:opus").row.option["aria-description"],
    "Not selected",
  );
  assert.deepEqual(changes, [["opus", "sonnet"], ["sonnet"]]);
});

test("provider-scoped ids distinguish models with the same id", () => {
  const instance = modelSelectorPrimitive({
    models: [
      { id: "shared", provider: "first", name: "First model" },
      { id: "shared", provider: "second", name: "Second model" },
    ],
  });

  const keys = instance.api.getChoices().map(({ value }) => value);
  assert.equal(keys[1], modelSelectorKey({ provider: "second", id: "shared" }));
  assert.notEqual(keys[0], keys[1]);
  assert.equal(instance.api.setValue(keys[1]), true);
  assert.equal(instance.api.name(instance.get()), "Model, Second model");
});

test("controlled multi-select keeps the owner's selection when a toggle is refused", () => {
  const selection = ["opus"];
  const instance = modelSelectorPrimitive({
    models,
    multiple: true,
    value: selection,
    defaultOpen: true,
    onValueChange: (next, details) => {
      assert.deepEqual(next, ["opus", "sonnet"]);
      details.cancel();
    },
  });
  assert.equal(instance.api.setValue("sonnet"), false);
  assert.deepEqual(instance.api.getValue(), ["opus"]);
  assert.deepEqual(selection, ["opus"]);
  assert.equal(instance.get().open, true);
});

test("selection arrays are independent of the host's arrays", () => {
  const defaultValue = ["opus"];
  const instance = modelSelectorPrimitive({
    models,
    multiple: true,
    defaultValue,
    onValueChange: (value) => value.pop(),
  });
  defaultValue.pop();
  instance.api.getValue().pop();
  assert.deepEqual(instance.api.getValue(), ["opus"]);
  instance.api.setValue("sonnet");
  assert.deepEqual(instance.api.getValue(), ["opus", "sonnet"]);
});

test("a fresh selector reads the current contents of a reused selection array", () => {
  for (const prop of ["defaultValue", "value"]) {
    const selection = ["opus"];
    const options = { models, multiple: true, [prop]: selection };
    const first = modelSelectorPrimitive(options);
    selection.push("sonnet");

    assert.deepEqual(first.api.getValue(), ["opus"]);
    assert.deepEqual(modelSelectorPrimitive(options).api.getValue(), ["opus", "sonnet"]);
  }
});

test("an unavailable model explains why and cannot be chosen", () => {
  const instance = modelSelectorPrimitive({
    models: [
      { id: "opus", name: "Opus", disabledReason: "Requires a paid plan" },
      { id: "sonnet", name: "Sonnet", disabledReason: "", description: "Fast" },
    ],
  });

  assert.equal(instance.api.itemState(instance.get(), "i:opus").row.description, "Requires a paid plan");
  assert.equal(instance.api.setValue("opus"), false);
  assert.equal(instance.api.itemState(instance.get(), "i:sonnet").row.description, "Fast");
  assert.equal(instance.api.setValue("sonnet"), false);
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
