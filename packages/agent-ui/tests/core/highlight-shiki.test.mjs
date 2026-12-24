import assert from "node:assert/strict";
import { test } from "node:test";
import { highlight } from "@kind-ui/agent-ui/highlight/shiki";

const joined = (tokens) => tokens.map((token) => token.content).join("");
const color = (tokens, content) => tokens.find((token) => token.content === content)?.color;

test("colors code with the syntax tokens and keeps its text", async () => {
  const code = 'const greeting = "hi";\r\n\r\n// done\n';
  const tokens = await highlight(code, "TS");
  assert.equal(joined(tokens), code);
  assert.equal(color(tokens, "const"), "var(--kind-syntax-token-keyword)");
  assert.equal(color(tokens, "// done"), "var(--kind-syntax-token-comment)");
});

test("keeps unknown and missing languages plain", async () => {
  assert.deepEqual(await highlight("const a", "no-such-language"), [{ content: "const a" }]);
  assert.deepEqual(await highlight("const a", undefined), [{ content: "const a" }]);
});

test("streaming matches a full highlight and keeps the tokens of complete lines", async () => {
  const code = "/* a comment\nstill the comment */\nconst total = `sum: ${1 + 2}`;\nexport default total;\n";
  let previous = [];
  let complete = 0;
  for (let end = 1; end <= code.length; end += 3) {
    const partial = code.slice(0, end);
    const tokens = await highlight(partial, "js");
    assert.equal(joined(tokens), partial);
    let length = 0;
    for (const token of previous) {
      length += token.content.length;
      if (length > complete) break;
      assert.ok(tokens.includes(token), `kept ${JSON.stringify(token.content)}`);
    }
    previous = tokens;
    complete = partial.lastIndexOf("\n") + 1;
  }
  const streamed = await highlight(code, "js");
  // Another language key, so the cache can't answer.
  assert.deepEqual(streamed, await highlight(code, "javascript"));
});

test("answers the same code from the cache", async () => {
  const first = await highlight("let cached = 1;", "ts");
  assert.equal(await highlight("let cached = 1;", "ts"), first);
});
