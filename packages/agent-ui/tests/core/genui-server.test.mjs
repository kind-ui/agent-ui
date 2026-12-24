import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { mock, test } from "node:test";
import { A2uiRequestProcessor, Catalog, RendererState, validatePayload } from "@a2ui/agent";
import { surfaceAction, surfaceState } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui";
import { genui } from "@kind-ui/agent-ui/adapters/ai-sdk/experimental/genui/server";
import { convertToModelMessages, readUIMessageStream, validateUIMessages } from "ai";
import { basicCatalogDocument, kindCatalogDocument } from "../../dist/adapters/ai-sdk/genui/catalogs.js";

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const basicDocument = json("../fixtures/a2ui/catalogs/basic/v1/catalog.json");
const kindDocument = json("../../src/core/genui/kind-catalog.v1.json");
const catalogs = [Catalog.fromJson(basicDocument), Catalog.fromJson(kindDocument)];
const recorded = json("../fixtures/shared/genui-streams/laptops.json");
const bytes = (value) => Buffer.byteLength(JSON.stringify(value));

/** The chunks a transform writes, a model token arriving every `ms` of a mocked clock. */
async function run(ui, chunks, ms = 25) {
  mock.timers.enable({ apis: ["Date"], now: 0 });
  try {
    let next = 0;
    const input = new ReadableStream({
      pull(controller) {
        mock.timers.tick(ms);
        if (next < chunks.length) controller.enqueue(chunks[next++]);
        else controller.close();
      },
    });
    const out = [];
    for await (const chunk of ui.transform(input)) out.push(chunk);
    return out;
  } finally {
    mock.timers.reset();
  }
}

/** A one-step answer whose text arrives in pieces of a few characters. */
const answer = (text, size = 4) => {
  const deltas = text.match(new RegExp(`.{1,${size}}`, "gs")) ?? [];
  return [
    { type: "start", messageId: "answer-1" },
    { type: "text-start", id: "t1" },
    ...deltas.map((delta) => ({ type: "text-delta", id: "t1", delta })),
    { type: "text-end", id: "t1" },
    { type: "finish", finishReason: "stop" },
  ];
};

const message = async (chunks) => {
  let last;
  for await (const snapshot of readUIMessageStream({ stream: ReadableStream.from(chunks) })) last = snapshot;
  return last;
};

const wire = (chunks) => {
  const surfaces = new Map();
  for (const chunk of chunks.filter((each) => each.type === "data-a2ui")) {
    const surface = surfaces.get(chunk.id) ?? { sent: 0, writes: 0 };
    surface.sent += bytes(chunk.data);
    surface.writes += 1;
    surface.final = bytes(chunk.data);
    surfaces.set(chunk.id, surface);
  }
  return surfaces;
};

test("the server's catalogs are A2UI's basic catalog and the Kind catalog: run npm run build:genui-server", () => {
  assert.deepEqual(basicCatalogDocument, basicDocument);
  assert.deepEqual(kindCatalogDocument, kindDocument);
});

test("the prompt teaches Express over both catalogs, or only the components asked for", () => {
  const { prompt } = genui();
  assert.match(prompt, /<a2ui>/);
  for (const signature of ["Column(", "Button(", "Table(", "Facts("])
    assert.ok(prompt.includes(`• ${signature}`));
  const pruned = genui({ components: ["Column", "Text", "Table"] }).prompt;
  assert.ok(pruned.includes("• Table(") && !pruned.includes("• Facts(") && !pruned.includes("• Button("));
  const basic = genui({ catalogs: ["basic"] }).prompt;
  assert.ok(!basic.includes("kindui.dev"));
  assert.throws(() => genui({ maxBlockBytes: 100 }), RangeError);
});

test("a recorded answer becomes its text and one surface, in order, which the server validator accepts", async () => {
  const out = await run(genui(), recorded);
  const { parts } = await message(out);
  const shown = parts.filter((part) => part.type !== "step-start");
  assert.deepEqual(
    shown.map((part) => part.type),
    ["text", "data-a2ui", "text"],
  );
  assert.equal(shown[0].text, "Here are the three laptops side by side, with my pick below.");
  assert.equal(shown[2].text, "Want me to look at refurbished models too?");
  assert.equal(shown[1].id, "laptops");
  validatePayload(catalogs, shown[1].data.messages);
  const textIds = out.filter((chunk) => chunk.type === "text-start").map((chunk) => chunk.id);
  assert.deepEqual(textIds, ["t1", "t1:1"]);
  assert.ok(!out.some((chunk) => chunk.type === "data-a2ui-error"));
});

test("each write keeps the earlier messages and sends no component twice unchanged", async () => {
  const writes = (await run(genui(), recorded)).filter((chunk) => chunk.type === "data-a2ui");
  assert.ok(writes.length > 2, `${writes.length} writes`);
  for (const [index, write] of writes.entries()) {
    const earlier = writes[index - 1]?.data.messages ?? [];
    assert.deepEqual(write.data.messages.slice(0, earlier.length), earlier);
  }
  const sent = writes
    .at(-1)
    .data.messages.flatMap((each) => (each.createSurface ?? each.updateComponents)?.components ?? []);
  const seen = new Set();
  for (const component of sent) {
    const key = JSON.stringify(component);
    assert.ok(!seen.has(key), `${component.id} sent twice unchanged`);
    seen.add(key);
  }
});

test("a surface's wire bytes stay within 3 times its final part, on the recorded answer and every basic example", async (t) => {
  const ui = genui();
  const parser = new A2uiRequestProcessor(catalogs).parser;
  const dir = new URL("../fixtures/a2ui/catalogs/basic/v1/examples/", import.meta.url);
  const answers = [["laptops", recorded]];
  for (const name of readdirSync(dir).sort()) {
    if (name === "incremental-dashboard.json") continue; // The validator rejects it (genui-server-validator).
    const { messages } = JSON.parse(readFileSync(new URL(name, dir), "utf8"));
    answers.push([name, answer(`Here it is.\n<a2ui>\n${parser.decompile(messages)}\n</a2ui>\nDone.`)]);
  }
  let worst = 0;
  for (const [name, chunks] of answers) {
    const out = await run(ui, chunks);
    assert.ok(
      !out.some((chunk) => chunk.type === "data-a2ui-error"),
      `${name} was rejected: ${out.find((chunk) => chunk.type === "data-a2ui-error")?.data.message}`,
    );
    for (const [id, { sent, final }] of wire(out)) {
      const ratio = sent / final;
      worst = Math.max(worst, ratio);
      assert.ok(ratio <= 3, `${name} ${id}: ${sent} B sent for a ${final} B part (${ratio.toFixed(2)}×)`);
    }
  }
  t.diagnostic(`worst: ${worst.toFixed(2)}× over ${answers.length} answers`);
});

test("a rejected block becomes an error part in its place, and the answer reads on", async () => {
  const text =
    'One.\n<a2ui>\nsurface("a")\nroot = Text("ok")\n</a2ui>\nTwo.\n<a2ui>\nsurface("b")\nroot = Widget("x")\n</a2ui>\nThree.';
  const { parts } = await message(await run(genui(), answer(text)));
  assert.deepEqual(
    parts.map((part) => part.type),
    ["text", "data-a2ui", "text", "data-a2ui-error", "text"],
  );
  assert.match(parts[3].data.message, /Widget/);
  assert.equal(parts.at(-1).text, "Three.");
});

test("a block over the limit is rejected before the validator reads past it", async () => {
  const fed = [];
  const openStream = A2uiRequestProcessor.prototype.openStream;
  const spy = mock.method(A2uiRequestProcessor.prototype, "openStream", function (options) {
    const stream = openStream.call(this, options);
    const feed = stream.feed.bind(stream);
    stream.feed = (chunk) => {
      fed.push(chunk);
      return feed(chunk);
    };
    return stream;
  });
  try {
    const rows = Array.from({ length: 400 }, (_, i) => `{spec: "Row ${i}"}`).join(", ");
    const text = `Before.\n<a2ui>\nsurface("big")\nroot = Table(_, [{key: "spec", label: "Spec"}], [${rows}])\nnope = Widget()\n</a2ui>\nAfter.`;
    const { parts } = await message(await run(genui({ maxBlockBytes: 2048 }), answer(text, 4096)));
    assert.deepEqual(
      parts.map((part) => part.type),
      ["text", "data-a2ui-error", "text"],
    );
    assert.match(parts[1].data.message, /longer than 2048 bytes/);
    assert.equal(parts[2].text, "After.");
    const read = fed.join("");
    assert.ok(!read.includes("Widget"), "the validator read past the limit");
    assert.ok(Buffer.byteLength(read) < 2048 + "Before.\n<a2ui>\n".length);
  } finally {
    spy.mock.restore();
  }
});

test("a block whose values name each other is rejected before it compiles", async () => {
  // Each list names the one before ten times: 400 characters that would compile to a million strings.
  const lists = Array.from({ length: 6 }, (_, i) => `v${i + 1} = [${Array(10).fill(`v${i}`).join(", ")}]`);
  const text = `<a2ui>\nsurface("s")\nroot = Text("hi")\nv0 = ["xxxxxxxx"]\n${lists.join("\n")}\n$/big = v6\n</a2ui>\nAfter.`;
  const started = performance.now();
  const out = await run(genui(), answer(text));
  assert.ok(performance.now() - started < 1000);
  const { parts } = await message(out);
  assert.deepEqual(
    parts.map((part) => part.type),
    ["data-a2ui", "data-a2ui-error", "text"],
  );
  assert.match(parts[1].data.message, /would compile to more than/);
  assert.ok(bytes(parts[0].data) < 1000);
  // A list named a few times, and a deep tree of components, are fine.
  const fine = `<a2ui>\nsurface("t")\nroot = Column([a, Row([b, Card(c)])])\nhello = "Hello there"\na = Text(hello)\nb = Text(hello)\nc = Text(hello)\n</a2ui>`;
  assert.ok(!(await run(genui(), answer(fine))).some((chunk) => chunk.type === "data-a2ui-error"));
});

test("the bound reads the block as the compiler parses it: separators, comments, names and statement ends", async () => {
  const L = `[${Array(10).fill('"xxxxxxxx"').join(", ")}]`;
  const chain = (name, sep, inside = "") =>
    Array.from(
      { length: 6 },
      (_, i) => `${name(i + 1)} =${sep}[${inside}${Array(10).fill(name(i)).join(", ")}${inside}]`,
    );
  const v = (i) => `v${i}`;
  const ré = (i) => `ré${i}`;
  const row = `{spec: "${"x".repeat(1000)}"}`;
  const variants = {
    semicolons: `surface("s"); root = Text("hi"); v0 = ${L}; ${chain(v, " ").join("; ")}; $/big = v6;`,
    "next-line values": `surface("s")\nroot = Text("hi")\nv0 =\n${L}\n${chain(v, "\n").join("\n")}\n$/big = v6`,
    "quotes in block comments": `surface("s")\nroot = Text("hi")\nv0 = ${L}\n${chain(v, " ", '/* " */ ').join("\n")}\n$/big = v6`,
    "lines the parser drops": `surface("s")\nroot = Text("hi")\n-- "\nv0 = ${L}\n${chain(v, " ").join("\n")}\n$/big = v6\n-- "`,
    "one line, no separators": `surface("s") root = Text("hi") v0 = ${L} ${chain(v, " ").join(" ")} $/big = v6`,
    "unicode names": `surface("s")\nroot = Text("hi")\nré0 = ${L}\n${chain(ré, " ").join("\n")}\n$/big = ré6`,
    "a name a later surface reuses": `surface("a")\nroot = Table(_, [{key: "spec", label: "Spec"}], [${Array(3000).fill("r").join(",")}])\nr = ${row}\nsurface("b")\nr = Text("y")\nroot = Column([r])`,
    "a row named 3000 times": `surface("s")\nr = ${row}\nroot = Table(_, [{key: "spec", label: "Spec"}], [${Array(3000).fill("r").join(",")}])`,
  };
  const tags = {
    "an upper-case tag": ["<A2UI>", "</A2UI>"],
    "a tag with attributes": ['<a2ui v="1">', "</a2ui >"],
  };
  const lines = (count) =>
    Array.from({ length: count }, (_, i) => `v${i + 1} = [${Array(10).fill(`v${i}`).join(", ")}]`);
  const unfinished = `surface("s")\nroot = Text("hi")\nv0 = ${L}; ${lines(5).join("; ")}; $/big = v5; z = [${Array(1500).fill("1").join(", ")}]`;
  const deep = `surface("s")\nroot = Text("hi")\nv0 = ${L}\n${lines(5).join("\n")}\n$/big = v5\nz = ${"[".repeat(6000)}`;
  const cases = [
    ...Object.entries(variants).map(([name, block]) => [name, `<a2ui>${block}</a2ui>After.`, 8]),
    ...Object.entries(tags).map(([name, [open, close]]) => [
      name,
      `Hi.\n${open}${variants.semicolons}${close}After.`,
      4,
    ]),
    ["statements before an unfinished one on their line", `<a2ui>${unfinished}</a2ui>After.`, 8],
    [
      "references in a statement the stream heals",
      `<a2ui>surface("s")\nr = ${row}\nroot = Text("hi")\nt = Text(variant=[${Array(3000).fill("r").join(",")}], text="Hello there")\n</a2ui>After.`,
      8,
    ],
    ...['"ab; ab; ab', "/* ab; ab; ab", '"""ab\nab\nab'].map((open) => [
      `a separator inside an unclosed ${open.slice(0, 3)}`,
      `<a2ui>surface("s")\nroot = Text("hi")\nv0 = ${L}; ${lines(5).join("; ")}; $/big = v5; z = ${open.replace("ab", "ab; ".repeat(600))}${open.startsWith("/*") ? " */ 1" : open.startsWith('"""') ? '"""' : '"'}\n</a2ui>After.`,
      4,
    ]),
    ["a backtick before the first statement", `<a2ui>\`${variants.semicolons}\n</a2ui>After.`, 4],
    ["a fence before the first statement", `<a2ui>\`\`\`${variants.semicolons}\n</a2ui>After.`, 4000],
    [
      "a second opening tag inside the block",
      `<a2ui>\n<a2ui>\n${variants["next-line values"]}\n</a2ui>After.`,
      4,
    ],
    [
      "an inner tag after a comment that ends at a carriage return",
      `<a2ui>\nsurface("s")\nq = [1, # c\r"""\n<a2ui></a2ui>\n# """\n]\n${variants["next-line values"].replace('surface("s")\n', "")}\n</a2ui>After.`,
      4,
    ],
    ["a block too deep to parse", `<a2ui>${deep}</a2ui>After.`, 100_000],
  ];
  for (const [name, text, size] of cases) {
    // No time passes, so batches are cut by size alone, as for a fast model.
    const out = await run(genui(), answer(text, size), 0);
    const largest = Math.max(
      0,
      ...out.filter((chunk) => chunk.type === "data-a2ui").map((chunk) => bytes(chunk.data)),
    );
    assert.ok(largest < 100_000, `${name}: a ${largest} B part was sent`);
    assert.ok(
      out.some((chunk) => chunk.type === "data-a2ui-error" && /would compile/.test(chunk.data.message)),
      `${name}: not rejected`,
    );
    const { parts } = await message(out);
    // A block with an inner closing tag is skipped to that tag, so what follows it reads as text.
    assert.ok(parts.at(-1).text.endsWith("After."), `${name}: the text after it was lost`);
  }
});

test("the fence stripping and the cut between complete statements are the ones @a2ui/agent's stream makes", async () => {
  // The library doesn't export it, so its own copy is loaded by path, here only.
  const { splitCompleteStatements: library, cleanExpressPayload: libraryClean } = await import(
    new URL(
      "../../../../node_modules/@a2ui/agent/src/inference-formats/express/response-stream.js",
      import.meta.url,
    ).href
  );
  const split = await import("../../dist/adapters/ai-sdk/genui/split.js");
  const ours = split.splitCompleteStatements;
  const pieces = [
    "v = [a, b]",
    'x = "a; b"',
    "/* c; */",
    "# c\n",
    "-- c\n",
    "\n",
    "; ",
    'r"q"',
    '"""t\nu"""',
    "y = Text(",
    ")",
    "{k: 1}",
    "z == 1",
    "[",
    "]",
    " w",
    '"',
    "=",
  ];
  let seed = 7;
  const random = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  for (let round = 0; round < 2000; round += 1) {
    const text = Array.from(
      { length: 1 + Math.floor(random() * 12) },
      () => pieces[Math.floor(random() * pieces.length)],
    ).join("");
    assert.deepEqual(ours(text), library(text, false), JSON.stringify(text));
    const fenced =
      ["", "`", "```", "```a2ui\n", " ``"][round % 5] + text + ["", "\n```", "`", " ```"][round % 4];
    assert.equal(
      split.cleanExpressPayload(fenced),
      libraryClean(fenced, fenced.length),
      JSON.stringify(fenced),
    );
  }
});

test("a small block right after a large one in the same delta isn't counted with it", async () => {
  const chunks = [
    { type: "text-start", id: "t" },
    { type: "text-delta", id: "t", delta: `<a2ui>\nsurface("a")\nroot = Text("${"x".repeat(900)}")\n` },
    { type: "text-delta", id: "t", delta: '</a2ui>\n<a2ui>\nsurface("b")\n' },
    { type: "text-delta", id: "t", delta: `root = Text("${"y".repeat(200)}")\n</a2ui> End.` },
    { type: "text-end", id: "t" },
  ];
  const out = await run(genui({ maxBlockBytes: 1024 }), chunks);
  assert.ok(!out.some((chunk) => chunk.type === "data-a2ui-error"));
  assert.deepEqual([...wire(out).keys()], ["a", "b"]);
});

test("a surface updated by many blocks stays within 3 times its final part on the wire", async () => {
  const updates = Array.from(
    { length: 19 },
    (_, i) => `<a2ui>\nsurface("s", update=true)\nroot = Text("v${i}")\n</a2ui>`,
  );
  const out = await run(
    genui(),
    answer(`<a2ui>\nsurface("s")\nroot = Text("v")\n</a2ui>\n${updates.join("\n")}`),
  );
  const { sent, final } = wire(out).get("s");
  assert.ok(sent / final <= 3, `${(sent / final).toFixed(2)}×`);
  const last = out
    .filter((chunk) => chunk.type === "data-a2ui")
    .at(-1)
    .data.messages.at(-1);
  assert.equal(last.updateComponents.components[0].text, "v18");
});

test("an aborted answer keeps what it showed, and its open block isn't an error", async () => {
  const chunks = answer('Hi.\n<a2ui>\nsurface("s")\nroot = Column([a, b])\na = Text("one")\nb = Te').slice(
    0,
    -2,
  );
  chunks.push({ type: "abort" });
  const out = await run(genui(), chunks);
  assert.ok(!out.some((chunk) => chunk.type === "data-a2ui-error"));
  assert.equal(out.at(-1).type, "abort");
  const last = out.filter((chunk) => chunk.type === "data-a2ui").at(-1);
  assert.deepEqual(
    last.data.messages.flatMap((each) =>
      (each.createSurface ?? each.updateComponents).components.map((c) => c.id),
    ),
    ["root", "a"],
  );
});

test("text parts in later steps are read too, against the same surfaces", async () => {
  const chunks = [
    { type: "start" },
    { type: "text-start", id: "s1" },
    { type: "text-delta", id: "s1", delta: '<a2ui>\nsurface("s")\nroot = Text("first")\n</a2ui>' },
    { type: "text-end", id: "s1" },
    { type: "tool-input-available", toolCallId: "c1", toolName: "search", input: {} },
    { type: "text-start", id: "s2" },
    {
      type: "text-delta",
      id: "s2",
      delta: 'Updated.\n<a2ui>\nsurface("s", update=true)\nroot = Text("second")\n</a2ui>',
    },
    { type: "text-end", id: "s2" },
    { type: "finish" },
  ];
  const { parts } = await message(await run(genui(), chunks));
  const surface = parts.find((part) => part.type === "data-a2ui");
  assert.equal(parts.filter((part) => part.type === "data-a2ui").length, 1);
  const texts = surface.data.messages.flatMap((each) =>
    (each.createSurface ?? each.updateComponents).components.map((c) => c.text),
  );
  assert.equal(texts.at(-1), "second");
});

/** A chat: the person asks, the recorded answer, then each later message. */
async function chat(...later) {
  const answered = await message(await run(genui(), recorded));
  return [
    { id: "ask-1", role: "user", parts: [{ type: "text", text: "Compare laptops" }] },
    answered,
    ...later,
  ];
}
const watch = (messageId, sourceComponentId = "watch") =>
  surfaceAction(
    {
      name: "watch_prices",
      surfaceId: "laptops",
      sourceComponentId,
      timestamp: "2026-12-21T10:00:00.000Z",
      context: { email: "ada@example.com", models: ["air", "xps", "zen"] },
      userMessage: "Watch these prices for me",
    },
    messageId,
  );
const modelText = (model) =>
  model.content.map((part) => (typeof part === "string" ? part : (part.text ?? ""))).join("");

test("an action goes back to the model as its A2UI message, and the surface as the A2UI it holds", async () => {
  const ui = genui();
  const messages = await chat({ id: "act-1", role: "user", ...watch("answer-1") });
  assert.deepEqual(
    messages.at(-1).parts.map((part) => part.type),
    ["text", "data-a2ui-action"],
  );
  const model = await convertToModelMessages(messages, { convertDataPart: ui.convertDataPart(messages) });
  const surface = modelText(model[1]);
  assert.match(
    surface,
    /^Here are the three laptops[\s\S]*<a2ui>\nsurface\("laptops"\)[\s\S]*<\/a2ui>[\s\S]*refurbished/,
  );
  assert.ok(surface.includes('compare = Table("Compared on what matters most"'));
  const action = modelText(model[2]);
  assert.match(action, /^Watch these prices for me/);
  assert.ok(action.includes(JSON.stringify(messages.at(-1).parts[1].data.message)));
});

test("an action from an earlier answer, or naming what that answer didn't show, is dropped and the model told", async () => {
  const ui = genui();
  const later = { id: "answer-2", role: "assistant", parts: [{ type: "text", text: "Sure." }] };
  for (const messages of [
    await chat({ id: "u2", role: "user", parts: [{ type: "text", text: "And tablets?" }] }, later, {
      id: "act-1",
      role: "user",
      ...watch("answer-1"),
    }),
    await chat({ id: "act-1", role: "user", ...watch("answer-1", "not-a-component") }),
    await chat({ id: "act-1", role: "user", ...watch("someone-else") }),
  ]) {
    const model = await convertToModelMessages(messages, { convertDataPart: ui.convertDataPart(messages) });
    const text = modelText(model.at(-1));
    assert.match(text, /was dropped: that surface is from an earlier answer/);
    assert.ok(!text.includes("ada@example.com"));
  }
});

test("an action still converts when the parts are copies, as validateUIMessages and createAgentUIStream make", async () => {
  const ui = genui();
  const messages = await chat({ id: "act-1", role: "user", ...watch("answer-1") });
  const copies = await validateUIMessages({ messages });
  assert.notEqual(copies.at(-1).parts[1], messages.at(-1).parts[1]);
  const model = await convertToModelMessages(copies, { convertDataPart: ui.convertDataPart(messages) });
  assert.match(modelText(model.at(-1)), /A2UI action:/);
});

test("other data parts go to the fallback; a rejected block's part tells the model why", async () => {
  const ui = genui();
  const messages = [
    {
      id: "a",
      role: "assistant",
      parts: [
        { type: "data-a2ui-error", data: { message: "Function 'Widget' is not defined" } },
        { type: "data-weather", data: { city: "Oslo" } },
      ],
    },
  ];
  const convert = ui.convertDataPart(messages, (part) => ({
    type: "text",
    text: `weather ${part.data.city}`,
  }));
  const model = await convertToModelMessages(messages, { convertDataPart: convert });
  assert.equal(
    modelText(model[0]),
    "(An A2UI block here was rejected and not shown: Function 'Widget' is not defined)weather Oslo",
  );
});

test("a surface sent back over its byte limit is left out before it's checked", async () => {
  const ui = genui({ maxBlockBytes: 1024 });
  const apply = mock.method(RendererState.prototype, "apply");
  try {
    const text = (size) => ({
      version: "1.0",
      createSurface: {
        surfaceId: "s",
        components: [{ id: "root", component: "Text", "@catalogId": catalogs[0].id, text: "x".repeat(size) }],
      },
    });
    const part = (size) => ({ type: "data-a2ui", id: "s", data: { surfaceId: "s", messages: [text(size)] } });
    const convert = ui.convertDataPart([]);
    assert.match(convert(part(100)).text, /^<a2ui>/);
    assert.equal(apply.mock.callCount(), 1);
    assert.equal(convert(part(9000)), undefined);
    assert.equal(apply.mock.callCount(), 1);
    const many = {
      ...part(10),
      data: { surfaceId: "s", messages: Array.from({ length: 20 }, () => text(900)) },
    };
    assert.equal(convert(many), undefined);
    assert.equal(apply.mock.callCount(), 1);
    // Messages that aren't the surface's, or don't check, are left out too.
    assert.equal(convert({ ...part(10), data: { surfaceId: "t", messages: [text(10)] } }), undefined);
    assert.equal(
      convert({ ...part(10), data: { surfaceId: "s", messages: [{ ...text(10), version: "0.9" }] } }),
      undefined,
    );
    let deep = {};
    for (let i = 0; i < 100_000; i += 1) deep = { deep };
    assert.equal(convert({ ...part(10), data: { surfaceId: "s", messages: [deep] } }), undefined);
    const unknown = text(10);
    unknown.createSurface.components[0].component = "Widget";
    assert.equal(convert({ ...part(10), data: { surfaceId: "s", messages: [unknown] } }), undefined);
  } finally {
    apply.mock.restore();
  }
});

test("surfaceState: only the newest answer's surface takes input, and streams while that answer does", () => {
  const sent = [];
  const chat = {
    status: "streaming",
    messages: [
      { id: "u1", role: "user" },
      { id: "a1", role: "assistant" },
      { id: "u2", role: "user" },
      { id: "a2", role: "assistant" },
    ],
    sendMessage: (message) => sent.push(message),
  };
  assert.deepEqual(
    [surfaceState(chat, "a1:2"), surfaceState(chat, "a2:1")].map(({ readOnly, streaming }) => [
      readOnly,
      streaming,
    ]),
    [
      [true, false],
      [false, true],
    ],
  );
  // A piece of an answer split around a steer acts for the answer itself.
  const piece = surfaceState(chat, "a2:after:s1:0");
  assert.equal(piece.messageId, "a2");
  piece.onAction({ name: "go", surfaceId: "s", sourceComponentId: "b", timestamp: "", context: {} });
  assert.equal(sent[0].parts.at(-1).data.messageId, "a2");
  assert.equal(surfaceState({ ...chat, status: "ready" }, "a2:1").streaming, false);
});
