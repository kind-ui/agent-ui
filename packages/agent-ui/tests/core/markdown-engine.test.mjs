import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createMarkdownEngine } from "@kind-ui/agent-ui/core";
import { math } from "@kind-ui/agent-ui/markdown/math";

const longAnswer = readFileSync(new URL("./fixtures/long-answer.md", import.meta.url), "utf8");

function* chunks(source, size) {
  for (let i = 0; i < source.length; i += size) yield source.slice(i, i + size);
}

const inside = (node) => node.children ?? node.blocks?.map((block) => block.node) ?? [];
const text = (node) => ("value" in node ? node.value : inside(node).map(text).join(""));
const find = (node, type) =>
  node.type === type
    ? node
    : inside(node)
        .map((child) => find(child, type))
        .find(Boolean);
const parseOne = (source, streaming = false) => createMarkdownEngine().set(source, streaming)[0].node;

test("streaming the 10k-token fixture parses only blocks that were not final", () => {
  const engine = createMarkdownEngine();
  let src = "";
  let previous = [];
  for (const chunk of chunks(longAnswer, 20)) {
    const parsesBefore = engine.stats().parses;
    src += chunk;
    const blocks = engine.set(src, true);
    const finalBefore = previous.filter((b) => b.final).length;
    assert.ok(engine.stats().parses - parsesBefore <= blocks.length - finalBefore);
    for (const [i, block] of previous.entries()) if (block.final) assert.equal(blocks[i], block);
    previous = blocks;
  }
  assert.ok(previous.filter((b) => b.final).length > 100);
  assert.ok(engine.stats().parses < (2 * longAnswer.length) / 20);
});

test("definition syntax inside code doesn't stop the split", () => {
  const blocks = createMarkdownEngine().set("Use `[^x]` here.\n\n```md\n[x]: /docs\n```\n\nA\n\nB", true);
  assert.equal(blocks.length, 4);
});

test("a streamed footnote keeps the final blocks and its continuation", () => {
  const head = "A claim[^1].\n\nB\n\nC\n\nD\n\n";
  const source = `${head}[^1]: The source.\n\n    More of the note.\n`;
  const engine = createMarkdownEngine();
  const [first] = engine.set(head, true);
  let src = head;
  for (const chunk of chunks(source.slice(head.length), 1)) {
    src += chunk;
    assert.equal(engine.set(src, true)[0], first);
  }
  assert.deepEqual(
    engine.set(src, false).map((b) => b.node),
    createMarkdownEngine()
      .set(src, false)
      .map((b) => b.node),
  );
  assert.equal(text(engine.set(src, false).at(-1).node), "The source.More of the note.");
});

test("final block keys are stable across appends", () => {
  const engine = createMarkdownEngine();
  let src = "";
  let finalKeys = [];
  for (const chunk of chunks(longAnswer, 20)) {
    src += chunk;
    const blocks = engine.set(src, true);
    assert.deepEqual(
      blocks.slice(0, finalKeys.length).map((b) => b.key),
      finalKeys,
    );
    finalKeys = blocks.filter((b) => b.final).map((b) => b.key);
  }
});

test("a finished stream matches a one-shot parse", () => {
  const engine = createMarkdownEngine();
  let src = "";
  for (const chunk of chunks(longAnswer, 20)) {
    src += chunk;
    engine.set(src, true);
  }
  const streamed = engine.set(src, false);
  const oneShot = createMarkdownEngine().set(src, false);
  assert.ok(streamed.every((b) => b.final));
  assert.deepEqual(
    streamed.map((b) => b.node),
    oneShot.map((b) => b.node),
  );
});

test("replaced source rebuilds", () => {
  const engine = createMarkdownEngine();
  engine.set("# A\n\nfoo", true);
  const blocks = engine.set("# B", true);
  assert.equal(blocks.length, 1);
  assert.equal(text(blocks[0].node), "B");
});

test("the streaming tail is repaired, and only while streaming", () => {
  assert.equal(text(find(parseOne("a **b", true), "strong")), "b");
  assert.equal(find(parseOne("a `b", true), "inlineCode").value, "b");
  assert.equal(find(parseOne("a **b"), "strong"), undefined);
  const code = find(parseOne("```js\nlet a", true), "code");
  assert.deepEqual(code, { type: "code", lang: "js", value: "let a", open: true });
  assert.equal(find(parseOne("```js\nlet a\n```", true), "code").open, undefined);
  assert.equal(find(parseOne("see [docs](https://exa", true), "link"), undefined);
});

test("raw html renders as text", () => {
  assert.equal(text(parseOne("<script>alert(1)</script>")), "<script>alert(1)</script>");
  assert.equal(text(parseOne("a <b>c</b>")), "a <b>c</b>");
});

test("unsafe link and image urls become null", () => {
  const url = (md) => (find(parseOne(md), "link") ?? find(parseOne(md), "image")).url;
  assert.equal(url("[x](javascript:alert(1))"), null);
  assert.equal(url("[x](< JaVaScRiPt:x>)"), null);
  assert.equal(url("[x](data:text/html,x)"), null);
  assert.equal(url("![x](javascript:x)"), null);
  assert.equal(url("[x](mailto:a@b.c)"), "mailto:a@b.c");
  assert.equal(url("[x](HTTPS://a.b)"), "HTTPS://a.b");
  assert.equal(url("[x][d]\n\n[d]: javascript:x"), null);
  assert.equal(url("[x][d]\n\n[d]: https://a.b"), "https://a.b");
});

test("relative Markdown links retain their source without a navigation target", () => {
  for (const path of [
    "src/main.ts",
    "/docs",
    "#settings",
    "//example.com/docs",
    "https:docs",
    "https:///docs",
    "https://:443/docs",
  ]) {
    const link = find(parseOne(`[x](${path})`), "link");
    assert.equal(link.url, null);
    assert.equal(link.source, path);
  }
  assert.equal(find(parseOne("![x](./diagram.png)"), "image").url, "./diagram.png");
  assert.equal(find(parseOne("[Compose](mailto:?subject=Hello)"), "link").url, "mailto:?subject=Hello");
});

const withMath = (source, streaming = false) =>
  createMarkdownEngine({ extensions: [math()] })
    .set(source, streaming)
    .map((block) => block.node.children);

test("math: `$…$` inline, `$$` fences and lone `$$…$$` show as formulas; prices don't", () => {
  const [[paragraph]] = withMath("Euler $e^{i\\pi}+1=0$ costs $5 and $10.");
  assert.deepEqual(paragraph.children[1], { type: "math", value: "e^{i\\pi}+1=0", display: false });
  assert.equal(text(paragraph), "Euler e^{i\\pi}+1=0 costs $5 and $10.");
  assert.deepEqual(withMath("$$\nx^2\n$$"), [[{ type: "math", value: "x^2", display: true }]]);
  assert.deepEqual(withMath("$$x = 1$$"), [[{ type: "math", value: "x = 1", display: true }]]);
  assert.equal(find(parseOne("Euler $e$ and $$x$$"), "math"), undefined);
});

test("math: a `$$` fence holds blank lines as one block, and stays text until it closes", () => {
  const blocks = withMath("$$\na\n\n- b\n$$\n\nafter");
  assert.deepEqual(blocks[0], [{ type: "math", value: "a\n\n- b", display: true }]);
  assert.equal(text(blocks[1][0]), "after");
  assert.deepEqual(withMath("$$\n\\int_0^1", true), [
    [{ type: "paragraph", children: [{ type: "text", value: "$$\n\\int_0^1" }] }],
  ]);
  assert.deepEqual(withMath("a $x^", true)[0][0].children, [{ type: "text", value: "a $x^" }]);
});

const details = [
  "Before\n\n<details>\n<summary>Why **this** works</summary>\n\nBody with `code`.\n\n- a\n- b\n\n```html\n</details>\n```\n\n</details>\n\nAfter\n\nB\n\nC\n\nD",
  "<details open><summary><b>Outer</b></summary>\n\n<details>\n<summary>Inner</summary>\n\nin\n\n</details>\n\nout\n\n</details>\nafter *it*\n\nmore",
  "<details>\n<summary>S</summary>\ninside *x*\n</details>\n\nafter",
  "- item\n\n  <details>\n  <summary>S</summary>\n\n  body\n\n  </details>\n- next\n\n> <details>\n>\n> quoted\n>\n> </details>\n\nend",
  "</details>\n\nstray\n\n<details>\n\nnever closed\n\nstill inside",
  '<details>\n<summary>\nTitle\n\n</summary>\n\nbody\n\n<br>\n</details>\n\n</summary>\n\n</details foo>\n\n<summary class="x"',
];

test("details hold the blocks up to their close, nested, in lists and quotes, and without blank lines", () => {
  const nodes = (source) =>
    createMarkdownEngine()
      .set(source, false)
      .flatMap((block) => block.node.children);
  const [before, first, after] = nodes(details[0]);
  assert.equal(text(before), "Before");
  assert.equal(first.open, false);
  assert.equal(first.summary.map(text).join(""), "Why this works");
  assert.equal(first.summary[1].type, "strong");
  assert.deepEqual(
    inside(first)
      .flatMap(inside)
      .map((node) => node.type),
    ["paragraph", "list", "code"],
  );
  assert.equal(find(first, "code").value, "</details>");
  assert.equal(text(after), "After");

  const [outer, rest] = nodes(details[1]);
  assert.equal(outer.open, true);
  assert.equal(outer.summary.map(text).join(""), "Outer");
  assert.deepEqual(
    inside(outer)
      .flatMap(inside)
      .map((node) => node.type),
    ["details", "paragraph"],
  );
  assert.equal(text(rest), "after it");

  assert.ok(find(nodes(details[2])[0], "emphasis"));
  const [list, quote] = nodes(details[3]);
  assert.equal(text(find(list, "details")), "body");
  assert.equal(text(find(quote, "details")), "quoted");
  const [stray, , open] = nodes(details[4]);
  assert.deepEqual(stray, { type: "text", value: "</details>" });
  assert.equal(text(open), "never closedstill inside");
  const [titled, ...outside] = nodes(details[5]);
  assert.equal(text(titled.summary[0]), "Title");
  assert.equal(text(titled), "body<br>");
  assert.deepEqual(outside.map(text), ["</summary>", "</details foo>", '<summary class="x"']);
});

test("a details tag inside code, a comment or a pre doesn't close it, and a summary keeps its code", () => {
  const node = parseOne(
    "<details>\n<summary>1. Use `Vec<u>`\n- and <b>`<b>`</b></summary>\nShow `</details>` here.\n<!-- </details> -->\n<pre></details></pre>\n</details>",
  ).children[0];
  assert.equal(node.summary.map(text).join(""), "1. Use Vec<u> - and <b>");
  assert.ok(text(node).startsWith("Show </details> here."));
  assert.equal(find({ children: node.summary }, "inlineCode").linked, true);
});

test("a details tag in another tag's attribute or a tilde fence is text", () => {
  const [div] = parseOne('<div title="<details>"> shown </div>').children;
  assert.equal(div.type, "text");
  const [node] = parseOne("<details>\n<summary>S</summary>\n~~~html\n</details>\n~~~\n</details>").children;
  assert.equal(find(node, "code").value, "</details>");
});

test("a streaming details keeps its earlier blocks, and its nested details, as the same objects", () => {
  const engine = createMarkdownEngine();
  const source =
    "<details>\n<summary>S</summary>\n\nOne.\n\nOne.\n\n<details>\n<summary>In</summary>\n\nTwo.\n\nThree.\n\n</details>\n\nFour.\n\n```ts\nconst five = 5;\n```\n\nSix.\n\nSeven words that stream.\n\n</details>\n\nAfter.";
  let before = [];
  let kept = 0;
  for (let end = 1; end <= source.length; end += 1) {
    const [block] = engine.set(source.slice(0, end), true);
    const blocks = find(block.node, "details")?.blocks ?? [];
    for (const [index, earlier] of before.entries()) {
      if (!earlier.final) continue;
      assert.equal(blocks[index], earlier);
      kept += 1;
    }
    before = blocks;
  }
  assert.equal(before.length, 7);
  assert.ok(before.every((block) => block.final));
  assert.ok(kept > 200);
  assert.equal(find(before[2].node, "details").blocks.length, 2);
});

test("appending inside a long open details parses only the new text", () => {
  const engine = createMarkdownEngine();
  let source = "<details>\n<summary>S</summary>\n\n";
  for (let index = 0; index < 50; index += 1) {
    source += `Paragraph ${index}.\n\n`;
    const before = engine.stats().parses;
    const blocks = engine.set(source, true);
    assert.equal(blocks.length, 1);
    if (index > 0) assert.equal(engine.stats().parses - before, 1);
  }
});

const open = [
  "| a | b |\n| - | - |\n| `x | *y |\n| 1 | **2** |\n\n| [l](https://a.b | c |\n",
  "| a | b |\r\n| - | - |\r\n| 1 | 2 |\r\n  | 3 | 4 |\r\nnot a row",
  "- a `b\n- *c\n- [d](https://e.f)\n  more\n- <b>g</b>\n* h\n1. i\n2. j",
  "- a\n\n- b[^1]\n\n  c\n- <details>\n  d\n- $x$ e",
  "- [a]\n- b\n- [a]: https://c.d\n- e",
  "```js\n   w\n    \n\nx  \n\ty\n```\nafter",
  "<details>\n\n- a\n- b\n\n</details>",
];

test("a streamed table, list or fence matches a full parse at every length", () => {
  const nodes = (engine, shown) => engine.set(shown, true).map((block) => block.node);
  const options = { extensions: [math()] };
  for (const source of open) {
    for (const size of [1, 7]) {
      const engine = createMarkdownEngine(options);
      let shown = "";
      for (const chunk of chunks(source, size)) {
        shown += chunk;
        assert.deepEqual(nodes(engine, shown), nodes(createMarkdownEngine(options), shown));
      }
      const shorter = source.slice(0, -5);
      assert.deepEqual(nodes(engine, shorter), nodes(createMarkdownEngine(options), shorter));
      const replaced = source.replace("a", "z");
      assert.deepEqual(nodes(engine, replaced), nodes(createMarkdownEngine(options), replaced));
    }
  }
});

test("a definition or an indented fence marker matches a full parse at every step", () => {
  const table = "| x |\n| - |\n| [a] |\n| b |\n";
  for (const steps of [
    [table, `${table}\n[a]: https://c.d`],
    ["    ```\n    a", "    ```\n    ab"],
    ["\t~~~\n\ta", "\t~~~\n\tab"],
    ["- [a]\n- [a]: https://e.com/", "- [a]\n- zzz"],
  ]) {
    const engine = createMarkdownEngine();
    const last = steps.at(-1);
    for (const [source, streaming] of [...steps.map((step) => [step, true]), [last, false]]) {
      assert.deepEqual(
        engine.set(source, streaming).map((block) => block.node),
        createMarkdownEngine()
          .set(source, streaming)
          .map((block) => block.node),
        JSON.stringify([source, streaming]),
      );
    }
  }
});

test("a longer table, list or fence doesn't make a chunk read more", () => {
  for (const [head, line] of [
    ["| a | b |\n| - | - |\n", "| one | two |\n"],
    ["", "- one item\n"],
    ["```js\n", "const one = 1;\n"],
  ]) {
    const engine = createMarkdownEngine();
    let source = head;
    for (let index = 0; index < 200; index += 1) {
      for (const half of [line.slice(0, 6), line.slice(6)]) {
        source += half;
        const before = engine.stats().characters;
        engine.set(source, true);
        assert.ok(engine.stats().characters - before <= head.length + 2 * line.length);
      }
    }
  }
});

test("streamed details match a one-shot parse at every length, and stay one block", () => {
  for (const source of details) {
    const engine = createMarkdownEngine();
    const settled = createMarkdownEngine();
    for (let end = 1; end <= source.length; end += 1) {
      const shown = source.slice(0, end);
      assert.deepEqual(
        engine.set(shown, true).map((block) => block.node),
        createMarkdownEngine()
          .set(shown, true)
          .map((block) => block.node),
      );
      assert.deepEqual(
        settled.set(shown, false).map((block) => block.node),
        createMarkdownEngine()
          .set(shown, false)
          .map((block) => block.node),
      );
    }
  }
  assert.equal(createMarkdownEngine().set("<details>\n\na\n\nb\n\nc\n\nd\n\ne", true).length, 1);
});

test("details carry no attributes, and other html inside stays text", () => {
  const node = parseOne(
    '<details onclick="x()" style="y">\n<summary onclick="x()">A <a href="javascript:x">[b](https://c.d)</a></summary>\n\n<img src=x onerror=alert(1)>\n\n</details>',
  ).children[0];
  assert.deepEqual(Object.keys(node).sort(), ["blocks", "open", "summary", "type"]);
  assert.equal(find({ children: node.summary }, "link"), undefined);
  assert.equal(text(node), "<img src=x onerror=alert(1)>");
});

test("links and images keep their target as written, title and place beside the checked url", () => {
  const link = find(parseOne('[`a.ts` **now**](a.ts:12 "Line 12")'), "link");
  assert.deepEqual(
    { ...link, children: [] },
    { type: "link", url: null, source: "a.ts:12", title: "Line 12", text: "a.ts now", children: [] },
  );
  assert.equal(find(parseOne("[![alt](/a.png)](/b)"), "image").linked, true);
  assert.equal("linked" in find(parseOne("![alt](/a.png)"), "image"), false);
  assert.equal(find(parseOne("```ts title=a.ts\nx\n```"), "code").meta, "title=a.ts");
});

test("a table keeps its rows' Markdown, without the markers of a list or quote around it", () => {
  const source = "> | a | b |\n> | :-- | --: |\n> | `x\\|y` | **2** |";
  assert.equal(find(parseOne(source), "table").markdown, "| a | b |\n| :--- | ---: |\n| `x\\|y` | **2** |");
});
