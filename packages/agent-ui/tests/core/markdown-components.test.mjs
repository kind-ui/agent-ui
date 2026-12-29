import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createMarkdownEngine,
  markdownHeading,
  markdownList,
  markdownTable,
  markdownViewPrimitive,
} from "@kind-ui/agent-ui/core";

const first = (source) => createMarkdownEngine().set(source, false)[0].node.children[0];

test("a heading component gets its depth and plain text", () => {
  assert.deepEqual(markdownHeading(first("## Set up `npm` *today*")), { depth: 2, text: "Set up npm today" });
});

test("a list component gets whether it's ordered and a start other than 1", () => {
  assert.deepEqual(markdownList(first("- a\n- b")), { ordered: false });
  assert.deepEqual(markdownList(first("1. a\n2. b")), { ordered: true });
  assert.deepEqual(markdownList(first("3. a\n4. b")), { ordered: true, start: 3 });
});

test("a table component gets what Markdown Table takes", () => {
  const table = first("| a | b |\n| - | - |\n| 1 | 2 |");
  assert.deepEqual(markdownTable(table, "Table"), {
    markdown: "| a | b |\n| --- | --- |\n| 1 | 2 |",
    columns: 2,
    label: "Table",
  });
});

test("a new components object with the same heading, list and table keeps the earlier one", () => {
  const heading = () => null;
  const view = markdownViewPrimitive({ source: "# A", components: { heading } });
  try {
    const before = view.get().components;
    view.setOptions({ source: "# A", components: { heading } });
    assert.equal(view.get().components, before);
    view.setOptions({ source: "# A", components: { heading, table: () => null } });
    assert.notEqual(view.get().components, before);
  } finally {
    view.destroy();
  }
});
