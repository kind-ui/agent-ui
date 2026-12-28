import assert from "node:assert/strict";
import { test } from "node:test";
import { conversationSearchPrimitive, findMatches, searchText } from "@kind-ui/agent-ui/core";
import { checkServer } from "@ui-sdk/core/testing";

test("host search results enable navigation without local messages", () => {
  const html = checkServer(
    conversationSearchPrimitive,
    { defaultOpen: true, defaultQuery: "needle", count: 2, current: 0, onNavigate: () => {} },
    "<root><count></count><previous></previous><next></next></root>",
  );
  assert.doesNotMatch(html, /aria-disabled="true"/);
  assert.doesNotMatch(html, /data-none/);
  const busy = checkServer(
    conversationSearchPrimitive,
    { defaultOpen: true, defaultQuery: "needle", count: 0, status: "busy" },
    "<root><count></count><next></next></root>",
  );
  assert.match(busy, /aria-disabled="true"/);
  assert.doesNotMatch(busy, /data-none/);
});

test("host results control count, navigation and search status", () => {
  const navigated = [];
  const options = {
    defaultOpen: true,
    defaultQuery: "needle",
    count: 3,
    current: 2,
    onNavigate: (index) => navigated.push(index),
  };
  const search = conversationSearchPrimitive(options);
  assert.equal(search.api.countText(search.get()), "3 of 3");
  search.api.next();
  search.api.previous();
  assert.deepEqual(navigated, [0, 1]);
  search.setOptions({ ...options, status: "busy" });
  assert.equal(search.api.countText(search.get()), "Searching");
  assert.equal(search.api.next, undefined);
  search.setOptions({ ...options, status: "error" });
  assert.equal(search.api.countText(search.get()), "Search failed");
  search.setOptions({ ...options, count: 0, current: -1 });
  assert.equal(search.api.countText(search.get()), "0 of 0");
  assert.equal(search.api.previous, undefined);
  search.destroy();
});

test("switching between local and host results replaces stale matches", () => {
  const options = { defaultOpen: true, defaultQuery: "needle", messages: [{ id: "1", text: "needle" }] };
  const search = conversationSearchPrimitive(options);
  search.setOptions({ ...options, count: 4, current: 1 });
  assert.equal(search.api.countText(search.get()), "2 of 4");
  search.setOptions(options);
  assert.equal(search.api.countText(search.get()), "1 of 1");
  search.destroy();
});

test("searchText reads Markdown as the text it renders", () => {
  assert.equal(searchText("**bold** [link](x)"), "bold link");
  assert.equal(searchText("run `npm test` now"), "run npm test now");
  assert.equal(searchText("a ![alt](https://x.test/a.png) b"), "a  b");
  const code = searchText("```ts\nconst x = 1\n```");
  assert.match(code, /const x = 1/);
  assert.doesNotMatch(code, /ts/);
});

test("searchText breaks lines between blocks, list items and table cells", () => {
  assert.deepEqual(searchText("a\n\n- b\n- c").split("\n"), ["a", "b", "c"]);
  assert.deepEqual(searchText("| h1 | h2 |\n| -- | -- |\n| a | b |").split("\n"), ["h1", "h2", "a", "b"]);
});

test("findMatches finds every occurrence in each text", () => {
  assert.deepEqual(findMatches(["a cat, a cat", "dog", "Cat"], "cat"), [
    { index: 0, start: 2, end: 5 },
    { index: 0, start: 9, end: 12 },
    { index: 2, start: 0, end: 3 },
  ]);
});

test("findMatches folds case and accents", () => {
  assert.deepEqual(findMatches(["My Résumé"], "resume"), [{ index: 0, start: 3, end: 9 }]);
});

test("findMatches matches nothing for a blank query or across a break", () => {
  assert.deepEqual(findMatches(["anything"], "  "), []);
  assert.deepEqual(findMatches(["foo\nbar"], "foo bar"), []);
});

test("findMatches finds matches wherever they fall in a long message", () => {
  const starts = (text, query) => findMatches([text], query).map(({ start }) => start);

  assert.deepEqual(starts("aaaaa", "aa"), [0, 2], "adjacent, without overlapping");
  const query = "émigré ".repeat(30).trim();
  assert.deepEqual(starts(`${query}, ${"-".repeat(500)}${query.toUpperCase()}`, query), [
    0,
    query.length + 502,
  ]);
  for (let gap = 0; gap < 300; gap += 1) {
    const second = 6 + gap;
    assert.deepEqual(starts(`needle${"-".repeat(gap)}NEEDLE`, "needle"), [0, second]);
    // 𐐀 and 𐐨 are one letter in two cases, each a surrogate pair.
    assert.deepEqual(starts(`𐐀x${"-".repeat(gap)}𐐨X`, "𐐀x"), [0, 3 + gap]);
    assert.deepEqual(starts(`e${"𐐀".repeat(gap)}É`, "e"), [0, 1 + 2 * gap]);
    assert.deepEqual(starts(`\udc00${"-".repeat(gap)}𐐀\udc00`, "\udc00"), [0, gap + 3]);
    assert.deepEqual(starts(`\udc00x${"-".repeat(gap)}𐐀x`, "\udc00x"), [0]);
  }
});
