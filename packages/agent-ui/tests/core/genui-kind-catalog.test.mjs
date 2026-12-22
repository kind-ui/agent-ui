import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Catalog } from "@a2ui/web_core/catalog";
import { dataTablePrimitive } from "@kind-ui/agent-ui/genui/data-table";
import { factsPrimitive } from "@kind-ui/agent-ui/genui/facts";

// The Kind catalog against A2UI's catalog rules (conformance/core/catalog.yaml), loaded with web_core's own
// `fromJson` as A2UI's harnesses load every published catalog.
const document = JSON.parse(
  readFileSync(new URL("../../src/core/genui/kind-catalog.v1.json", import.meta.url), "utf8"),
);
const blocks = { Table: dataTablePrimitive, Facts: factsPrimitive };

/** A copy with `enum` and `required` sorted, which the rules compare as sets. */
const normalized = (value) =>
  Array.isArray(value)
    ? value.map(normalized)
    : value && typeof value === "object"
      ? Object.fromEntries(
          Object.entries(value).map(([key, entry]) => [
            key,
            (key === "enum" || key === "required") && Array.isArray(entry)
              ? [...entry].sort()
              : normalized(entry),
          ]),
        )
      : value;

const refs = (value) =>
  Array.isArray(value)
    ? value.flatMap(refs)
    : value && typeof value === "object"
      ? Object.entries(value).flatMap(([key, entry]) => (key === "$ref" ? [entry] : refs(entry)))
      : [];

test("selfContained: every $ref in the validation schema resolves within it", () => {
  const schema = Catalog.fromJson(document).validationSchema;
  const found = refs(schema);
  assert.ok(found.length > 0);
  for (const ref of found) {
    assert.ok(ref.startsWith("#"), `${ref} leaves the catalog`);
    let target = schema;
    for (const token of ref.slice(2).split("/")) {
      const key = token.replaceAll("~1", "/").replaceAll("~0", "~");
      assert.ok(target && typeof target === "object" && key in target, `${ref} doesn't resolve`);
      target = target[key];
    }
  }
});

test("round_trip: fromJson(catalog).toJson() is the catalog, and serializing again changes nothing", () => {
  const once = Catalog.fromJson(document).toJson();
  assert.deepEqual(normalized(once), normalized(document));
  assert.deepEqual(normalized(Catalog.fromJson(once).toJson()), normalized(once));
});

test("each block's properties are options its primitive takes", () => {
  assert.deepEqual(Object.keys(document.components).sort(), Object.keys(blocks).sort());
  for (const [name, primitive] of Object.entries(blocks)) {
    const options = Object.keys(primitive.options ?? {});
    const props = Object.keys(document.components[name].properties).filter((key) => key !== "component");
    assert.deepEqual(
      props.filter((key) => !options.includes(key)),
      [],
      `${name} has properties its primitive doesn't take`,
    );
  }
});

test("the authoring skill embeds this catalog, so it's regenerated when the catalog changes", () => {
  const skill = readFileSync(
    new URL("../../src/core/genui/skills/a2ui-kind-catalog/SKILL.md", import.meta.url),
    "utf8",
  );
  const embedded = skill.split("### Catalog Schema:\n")[1]?.split("\n")[0];
  assert.ok(embedded, "the skill has no catalog schema");
  assert.deepEqual(JSON.parse(embedded), document);
});
