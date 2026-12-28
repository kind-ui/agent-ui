import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";
import { allowClipboard, readClipboard } from "../clipboard.js";
import { isWebElements, layerOf } from "../layer.js";

type HighlightRequest = { code: string; resolve: (tokens: { content: string; color?: string }[]) => void };
type Fixture = {
  kindMarkdown: {
    source: string;
    records: { parses: number; open: number; final: number }[];
    append(chunk: string): void;
    finish(): void;
  };
  kindCode: { requests: HighlightRequest[]; setCode(code: string): void; append(chunk: string): void };
};

const open = async (page: Page, name: string) => {
  await page.goto(`/?c=markdown&case=${name}`);
  await expect(
    page.locator('[data-slot="kind-markdown"], [data-slot="kind-code-block"]').first(),
  ).toBeAttached();
};
const code = (page: Page) => page.locator('[data-slot="kind-code-block-code"] code').first();

test("sets the direction of each prose block independently", async ({ page }) => {
  await open(page, "stream");
  await page.evaluate(() => {
    const { kindMarkdown } = window as unknown as Fixture;
    kindMarkdown.append("An English paragraph.\n\nשלום עולם.\n\nAnother English paragraph.");
  });
  const blocks = page.locator("[data-block-key]");
  await expect(blocks).toHaveCount(3);
  await expect(blocks.nth(0)).toHaveCSS("direction", "ltr");
  await expect(blocks.nth(1)).toHaveCSS("direction", "rtl");
  await expect(blocks.nth(2)).toHaveCSS("direction", "ltr");
});

test("updates a streamed prose block's direction when its first strong character arrives", async ({
  page,
}) => {
  await open(page, "stream");
  await page.evaluate(() => (window as unknown as Fixture).kindMarkdown.append("123"));
  const block = page.locator("[data-block-key]");
  await expect(block).toHaveCSS("direction", "ltr");
  await page.evaluate(() => (window as unknown as Fixture).kindMarkdown.append(" שלום"));
  await expect(block).toHaveCSS("direction", "rtl");
});

test("a code block reads left to right even when its code starts in a right-to-left script", async ({
  page,
}) => {
  await open(page, "stream");
  await page.evaluate(() => {
    const { kindMarkdown } = window as unknown as Fixture;
    kindMarkdown.append("```\nשלום = 1\nprint(שלום)\n```\n\n");
  });
  await expect(page.locator("[data-block-key]")).toHaveCount(1);
  await expect(code(page)).toHaveCSS("direction", "ltr");
});

test("streams the 10k-token answer: final blocks keep their nodes and place, and only open blocks parse", async ({
  page,
}) => {
  await open(page, "stream");
  const result = await page.evaluate(async () => {
    const { kindMarkdown } = window as unknown as Fixture;
    type Shift = PerformanceEntry & {
      value: number;
      sources: { previousRect: DOMRect; currentRect: DOMRect }[];
    };
    const shifts: number[] = [];
    // A shift whose sources all paint where they were is sub-pixel snapping while the view follows, not movement.
    const visible = ({ previousRect: a, currentRect: b }: Shift["sources"][number]) =>
      a.x !== b.x || a.y !== b.y || a.width !== b.width || a.height !== b.height;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as Shift[])
        if (entry.sources.some(visible)) shifts.push(entry.value);
    }).observe({ type: "layout-shift" });
    const kept = new Map<string, Element>();
    // Measured after a rendered frame, since a final block can't move once painted.
    const tops = new Map<string, number>();
    const moved: string[] = [];
    const replaced: string[] = [];
    const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const wrappers = () => [...document.querySelectorAll<HTMLElement>("[data-block-key]")];
    const source = kindMarkdown.source;
    for (let at = 0, step = 0; at < source.length; at += 20, step++) {
      kindMarkdown.append(source.slice(at, at + 20));
      const { final } = kindMarkdown.records[kindMarkdown.records.length - 1] as { final: number };
      const all = wrappers();
      for (const [key, el] of kept) {
        if (all.find((wrapper) => wrapper.dataset.blockKey === key) !== el) replaced.push(key);
      }
      for (const el of all.slice(0, final)) {
        if (!kept.has(el.dataset.blockKey as string)) kept.set(el.dataset.blockKey as string, el);
      }
      if (step % 25 === 0) {
        await frame();
        for (const [key, el] of kept) {
          const top = (el as HTMLElement).offsetTop;
          if (Math.abs(top - (tops.get(key) ?? top)) > 0.5) moved.push(key);
          tops.set(key, top);
        }
      }
    }
    await frame();
    const over = kindMarkdown.records.filter((record) => record.parses > record.open).length;
    return { kept: kept.size, replaced, moved: [...new Set(moved)], shifts, over };
  });
  expect(result.replaced).toEqual([]);
  expect(result.moved).toEqual([]);
  expect(result.shifts).toEqual([]);
  expect(result.over).toBe(0);
  expect(result.kept).toBeGreaterThan(100);
});

test("unsafe links and raw HTML render as text", async ({ page }) => {
  await open(page, "unsafe");
  const view = page.locator('[data-slot="kind-markdown"]');
  await expect(view).toContainText("A bad link and <img src=x onerror=alert(1)> stay text.");
  await expect(view.locator("a")).toHaveCount(0);
  await expect(view.locator("img")).toHaveCount(0);
});

test("copies code to the clipboard and announces it", async ({ page, context, browserName }) => {
  await allowClipboard(context, browserName);
  await open(page, "answer");
  const copy = page.getByRole("button", { name: "Copy code" });
  await expect(copy).not.toHaveAttribute("role", "button");
  await copy.click();
  await expect.poll(() => readClipboard(page, browserName)).toContain("async function retry<T>");
  await expect(page.getByRole("button", { name: "Copy code" })).toHaveAttribute("data-copied", "");
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.querySelectorAll("[aria-live]")].map((el) => el.textContent).join("|"),
      ),
    )
    .toContain("Copied");
});

test("wrap toggles line wrapping", async ({ page }) => {
  await open(page, "answer");
  const wrap = page.getByRole("button", { name: "Wrap lines" });
  await expect(wrap).toHaveAttribute("aria-pressed", "false");
  await wrap.click();
  await expect(wrap).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-slot="kind-code-block"]')).toHaveAttribute("data-wrap", "");
});

test("shows highlighted tokens and ignores a late result for replaced code", async ({ page }) => {
  await open(page, "highlight");
  await expect(code(page)).toHaveText("const a = 1;");
  // Resolves every request for `source`: under StrictMode, a discarded first instance asks too.
  const resolve = (source: string, tokens: { content: string; color?: string }[]) =>
    page.evaluate(
      ([c, t]) => {
        for (const request of (window as unknown as Fixture).kindCode.requests)
          if (request.code === c) request.resolve(t as never);
      },
      [source, tokens] as const,
    );
  const requested = () =>
    page.evaluate(() => (window as unknown as Fixture).kindCode.requests.map((request) => request.code));
  await page.evaluate(() => (window as unknown as Fixture).kindCode.setCode("let b = 2;"));
  await resolve("const a = 1;", [{ content: "const", color: "rgb(200, 0, 0)" }, { content: " a = 1;" }]);
  await expect.poll(requested).toContain("let b = 2;");
  await expect(code(page)).toHaveText("let b = 2;");
  await expect(code(page).locator('[style*="--kind-code-block-token"]')).toHaveCount(0);
  await resolve("let b = 2;", [{ content: "let", color: "rgb(0, 0, 200)" }, { content: " b = 2;" }]);
  await expect(code(page).locator("span span").first()).toHaveCSS("color", "rgb(0, 0, 200)");
  await expect(code(page)).toHaveText("let b = 2;");
});

test("a light-dark() token color follows color-scheme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await open(page, "highlight");
  await expect(code(page)).toHaveText("const a = 1;");
  await page.evaluate(() => {
    for (const request of (window as unknown as Fixture).kindCode.requests)
      request.resolve([
        { content: "const", color: "light-dark(rgb(0, 0, 200), rgb(0, 200, 0))" },
        { content: " a = 1;" },
      ]);
  });
  const keyword = code(page).locator("span span").first();
  await expect(keyword).toHaveCSS("color", "rgb(0, 200, 0)");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(keyword).toHaveCSS("color", "rgb(0, 0, 200)");
});

test("colors streamed code with shiki, keeping the lines it colored", async ({ page }) => {
  await open(page, "shiki");
  const append = (chunk: string) =>
    page.evaluate((next) => (window as unknown as Fixture).kindCode.append(next), chunk);
  await append('const name = "kind";\nexp');
  const keyword = code(page).locator('[style*="--kind-syntax-token-keyword"]').first();
  await expect(keyword).toHaveText("const");
  const plain = await code(page).evaluate((el) => getComputedStyle(el).color);
  await expect(keyword).not.toHaveCSS("color", plain);
  const first = await keyword.elementHandle();
  await append("ort default name;\n");
  await expect(
    code(page).locator('[style*="--kind-syntax-token-keyword"]').filter({ hasText: "export" }),
  ).toHaveCount(1);
  await expect(code(page)).toHaveText('const name = "kind";export default name;');
  expect(await first?.evaluate((el) => el.isConnected && el.textContent)).toBe("const");
});

test("streaming code follows its end", async ({ page }) => {
  await open(page, "code-stream");
  const viewport = page.locator('[data-slot="scroll-area-viewport"]');
  for (let line = 0; line < 60; line++)
    await page.evaluate((n) => (window as unknown as Fixture).kindCode.append(`console.log(${n});\n`), line);
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
    .toBeLessThanOrEqual(1);
  expect(await viewport.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  await expect(page.locator("[data-line]")).toHaveCount(60);
  await expect(page.locator('[data-slot="kind-code-block-code"]')).toHaveAttribute("data-line-numbers", "");
});

test("toggling a Code Block header keeps the reader's viewport", async ({ page }, testInfo) => {
  test.skip(layerOf(testInfo) !== "react", "React fixture");
  await open(page, "toggle-code-header");
  const viewport = page.locator('[data-slot="scroll-area-viewport"]');
  await viewport.focus();
  await viewport.evaluate((el) => {
    el.scrollTop = 100;
  });

  await expect(viewport).toBeFocused();
  expect(await viewport.evaluate((el) => el.scrollTop)).toBe(100);
  const original = await viewport.elementHandle();
  for (const header of [true, false]) {
    await page.evaluate(() => (window as unknown as { toggleCodeHeader(): void }).toggleCodeHeader());
    await expect(page.getByRole("button", { name: "Copy code" })).toHaveCount(Number(header));
    expect(await original?.evaluate((el) => el.isConnected)).toBe(true);
    await expect(viewport).toBeFocused();
    expect(await viewport.evaluate((el) => el.scrollTop)).toBe(100);
  }
});

for (const header of [true, false]) {
  test(`toggling a Code Block diagram keeps the viewport with the header ${header ? "on" : "off"}`, async ({
    page,
  }, testInfo) => {
    test.skip(layerOf(testInfo) !== "react", "React fixture");
    await open(page, header ? "toggle-code-diagram" : "toggle-headerless-code-diagram");
    const viewport = page.locator('[data-slot="scroll-area-viewport"]');
    await viewport.focus();
    await viewport.evaluate((el) => {
      el.scrollTop = 100;
    });
    expect(await viewport.evaluate((el) => el.scrollTop)).toBe(100);
    const original = await viewport.elementHandle();
    for (const hasDiagram of [true, false]) {
      await page.evaluate(() => (window as unknown as { toggleCodeDiagram(): void }).toggleCodeDiagram());
      await expect(page.locator('[data-slot="kind-code-block-diagram"]')).toHaveCount(Number(hasDiagram));
      expect(await original?.evaluate((el) => el.isConnected)).toBe(true);
      await expect(viewport).toBeFocused();
      expect(await viewport.evaluate((el) => el.scrollTop)).toBe(100);
    }
  });
}

test("removing a full-screen diagram keeps the exit control", async ({ page }, testInfo) => {
  test.skip(layerOf(testInfo) !== "react", "React fixture");
  await open(page, "remove-fullscreen-diagram");
  const fullscreen = page.getByRole("button", { name: "Full screen", exact: true });
  await fullscreen.click();
  await expect(fullscreen).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => (window as unknown as { toggleCodeDiagram(): void }).toggleCodeDiagram());
  await expect(fullscreen).toHaveAttribute("aria-pressed", "true");
  await fullscreen.click();
  await expect(fullscreen).toHaveCount(0);
});

test("a wide table scrolls sideways inside its container and copies as TSV", async ({
  page,
  context,
  browserName,
}) => {
  await allowClipboard(context, browserName);
  await open(page, "table");
  const table = page.locator('[data-slot="kind-markdown-table"]');
  const viewport = table.locator('[data-slot="scroll-area-viewport"]');
  const [frame, root] = await Promise.all([
    page.locator('[data-slot="kind-markdown"]').evaluate((el) => el.getBoundingClientRect().width),
    table.evaluate((el) => el.getBoundingClientRect().width),
  ]);
  expect(root).toBeLessThanOrEqual(frame);
  expect(await viewport.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await page.getByRole("button", { name: "Copy table" }).click();
  await expect
    .poll(() => readClipboard(page, browserName))
    .toMatch(/^Region\tRequests\tErrors\t.*\nus-east-1\t18,204,113\t/);
});

test("table copy actions stay clear of the last heading and each other at 340px", async ({ page }) => {
  await page.setViewportSize({ width: 340, height: 640 });
  await open(page, "table");
  const heading = page.getByRole("columnheader", { name: "Escalation" });
  const copy = page.getByRole("button", { name: "Copy table", exact: true });
  const formats = page.getByRole("button", { name: "Copy as", exact: true });
  await heading.scrollIntoViewIfNeeded();
  await copy.focus();

  const bounds = (part: typeof heading) =>
    part.evaluate((element) => {
      const { left, top, right, bottom } = element.getBoundingClientRect();
      return { left, top, right, bottom };
    });
  const [cell, copyButton, formatsButton] = await Promise.all([
    bounds(heading),
    bounds(copy),
    bounds(formats),
  ]);
  const overlaps = (a: typeof cell, b: typeof cell) =>
    a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  expect.soft(overlaps(cell, copyButton), "Copy does not cover the last heading").toBe(false);
  expect.soft(overlaps(cell, formatsButton), "Copy as does not cover the last heading").toBe(false);
  expect(overlaps(copyButton, formatsButton), "the copy buttons do not overlap").toBe(false);
});

test("has no axe violations", async ({ page }) => {
  await open(page, "answer");
  const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
  expect(violations).toEqual([]);
});

test("code blocks and tables are live UI SDK primitives agents can use", async ({ page }) => {
  await open(page, "answer");
  await expectAgentActions(page, "Code", ["copy", "toggleWrap"]);
  await expectAgentActions(page, "Table", ["copy"]);
  await page.evaluate(() =>
    (window as unknown as { agent: { act(input: unknown): Promise<unknown> } }).agent.act({
      steps: [{ ref: "Code", action: "toggleWrap" }],
    }),
  );
  await expect(page.locator('[data-slot="kind-code-block"]')).toHaveAttribute("data-wrap", "");
});

const append = (page: Page, chunk: string) =>
  page.evaluate((text) => (window as unknown as Fixture).kindMarkdown.append(text), chunk);

test("math and Mermaid render through extensions, and one that can't shows its source", async ({ page }) => {
  await open(page, "extensions");
  await page.evaluate(() => {
    const { kindMarkdown } = window as unknown as Fixture;
    kindMarkdown.append(kindMarkdown.source);
    kindMarkdown.finish();
  });
  const formulas = page.locator('[data-slot="kind-markdown-math"]');
  await expect(formulas).toHaveCount(3);
  await expect(formulas.nth(0).locator("math")).toBeAttached();
  await expect(formulas.nth(1)).toHaveAttribute("data-display", "");
  await expect(formulas.nth(1).locator("math")).toBeAttached();
  await expect(formulas.nth(2)).toHaveAttribute("data-error", "");
  await expect(formulas.nth(2)).toHaveText("$\\notacommand{x}$");

  const blocks = page.locator('[data-slot="kind-code-block"]');
  const [diagram, broken] = [blocks.nth(0), blocks.nth(1)];
  await expect(diagram.getByRole("img", { name: "Diagram" }).locator("svg")).toBeVisible();
  await expect(diagram.locator('[data-slot="kind-code-block-code"]')).toBeHidden();
  const view = diagram.getByRole("button", { name: "Show code" });
  await view.click();
  await expect(view).toHaveAttribute("aria-pressed", "true");
  await expect(diagram.locator('[data-slot="kind-code-block-code"]')).toContainText("flowchart LR");
  await expect(diagram.getByRole("img", { name: "Diagram" })).toBeHidden();

  await expect(broken.locator('[data-slot="kind-code-block-language"]')).toHaveAttribute(
    "data-note",
    "Diagram couldn't render",
  );
  await expect(broken.locator('[data-slot="kind-code-block-code"]')).toContainText("not a diagram");
  await expect(broken.getByRole("button", { name: "Show code" })).toHaveCount(0);
});

test("a streaming $$ stays text and a mermaid fence stays code until each closes", async ({ page }) => {
  await open(page, "extensions");
  const view = page.locator('[data-slot="kind-markdown"]');
  const formulas = page.locator('[data-slot="kind-markdown-math"]');
  await append(page, "The sum:\n\n$$\n\\sum_i x_i");
  await expect(view).toContainText("$$ \\sum_i x_i");
  await expect(formulas).toHaveCount(0);
  await append(page, "\n$$\n\n");
  await expect(formulas.locator("math")).toBeAttached();

  await append(page, "```mermaid\nflowchart LR\n  A --> B");
  await expect(view.locator('[data-slot="kind-code-block-code"]')).toContainText("A --> B");
  await expect(view.getByRole("img", { name: "Diagram" })).toHaveCount(0);
  await append(page, "\n```\n");
  await expect(view.getByRole("img", { name: "Diagram" }).locator("svg")).toBeVisible();
});

test("Mermaid loads only once a diagram shows", async ({ page }) => {
  // KaTeX can't be checked here: the dev server bundles it with the math syntax, which a production build tree-shakes.
  const requested: string[] = [];
  page.on("request", (request) => requested.push(new URL(request.url()).pathname));
  const loaded = () => requested.some((path) => path.endsWith("/deps/mermaid.js"));
  await open(page, "extensions");
  await append(page, "Then $x$, and code:\n\n```ts\nlet a\n```\n\n");
  await expect(page.locator('[data-slot="kind-markdown-math"] math')).toBeAttached();
  expect(loaded()).toBe(false);
  await append(page, "```mermaid\nflowchart LR\n  A --> B\n```\n");
  await expect(page.getByRole("img", { name: "Diagram" }).locator("svg")).toBeVisible();
  expect(loaded()).toBe(true);
});

test("copies a table as Markdown, CSV and HTML from its menu, by keyboard", async ({
  page,
  context,
  browserName,
}) => {
  await allowClipboard(context, browserName);
  await open(page, "answer");
  const trigger = page.getByRole("button", { name: "Copy as", exact: true });
  const copyAs = async (item: string) => {
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menuitem")).toHaveText(["Copy as Markdown", "Copy as CSV", "Copy as HTML"]);
    await page.getByRole("menuitem", { name: item }).press("Enter");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(page.getByRole("button", { name: "Copy table", exact: true })).toHaveAttribute(
      "data-copied",
      "",
    );
  };
  await copyAs("Copy as Markdown");
  await expect.poll(() => readClipboard(page, browserName)).toMatch(/^\| Attempt .*\n\| ---: \| ---: \|/);
  await copyAs("Copy as CSV");
  await expect.poll(() => readClipboard(page, browserName)).toMatch(/^Attempt,.*\r?\n1,250 ms,/);
  await copyAs("Copy as HTML");
  await expect
    .poll(() => readClipboard(page, browserName))
    .toMatch(/^<table><thead><tr><th align="right">Attempt<\/th>/);
  if (browserName === "chromium") {
    const html = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      return (await item?.getType("text/html"))?.text();
    });
    expect(html).toContain("<table");
  }
});

test("details open from their summary, and nest", async ({ page }) => {
  await open(page, "details");
  const outer = page.getByRole("button", { name: "Why four, not five?" });
  const body = page.getByText("A fifth attempt waits");
  await expect(outer).toHaveAttribute("aria-expanded", "false");
  await expect(body).toBeHidden();
  await outer.focus();
  await page.keyboard.press("Enter");
  await expect(outer).toHaveAttribute("aria-expanded", "true");
  await expect(body).toBeVisible();
  await expect(page.getByRole("button", { name: "Timings" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("table")).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished)));
  const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
  expect(violations).toEqual([]);
  await outer.click();
  await expect(body).toBeHidden();
  await expectAgentActions(page, "Why four, not five?", ["expand", "press"]);
});

test("components render links, images and code, and finished blocks keep theirs as text streams", async ({
  page,
}) => {
  await open(page, "components");
  const view = page.locator('[data-slot="kind-markdown"]');
  const link = (name: string) => view.getByRole("link", { name });
  await expect(link("src/retry.ts line 12")).toHaveAttribute("href", "/files/src/retry.ts:12");
  await expect(link("src/retry.ts line 12")).toHaveAttribute("data-text", "src/retry.ts line 12");
  await expect(link("the earlier chat")).toHaveAttribute("href", "/threads/42");
  await expect(view.locator("s")).toHaveText("a bad one");
  await expect(link("src/auth.ts")).toHaveAttribute("href", "/files/src/auth.ts");
  await expect(view.getByRole("button", { name: "A graph of retries" })).toBeVisible();
  await expect(link("A badge").locator("button")).toHaveCount(0);
  await expect(view.locator("figcaption")).toHaveText("title=retry.ts");
  // A path in code links on its own, never inside a link or a details' button.
  await expect(view.locator(":is(a, button) a")).toHaveCount(0);
  await expect(view.getByRole("button", { name: "Why src/auth.ts waits" })).toBeVisible();

  const finished = await view.locator("[data-block-key] :is(a, button, figure)").elementHandles();
  await page.evaluate(() => {
    const { kindMarkdown } = window as unknown as {
      kindMarkdown: { renders: string[]; append(text: string): void };
    };
    kindMarkdown.append("\nOne.\n\nTwo.\n\n");
    kindMarkdown.renders.length = 0;
    for (const word of ["Three ", "[four](thread:4) ", "five ", "six"]) kindMarkdown.append(word);
  });
  await expect(link("four")).toHaveAttribute("href", "/threads/4");
  const renders = await page.evaluate(
    () => (window as unknown as { kindMarkdown: { renders: string[] } }).kindMarkdown.renders,
  );
  expect([...new Set(renders)]).toEqual(["thread:4"]);
  for (const el of finished) expect(await el.evaluate((node) => node.isConnected)).toBe(true);
});

test("text streaming into details renders none of the blocks before it again", async ({ page }) => {
  await open(page, "components");
  const renders = await page.evaluate(() => {
    const { kindMarkdown } = window as unknown as {
      kindMarkdown: { renders: string[]; append(text: string): void };
    };
    kindMarkdown.append(
      "\n<details open>\n<summary>Steps</summary>\n\n[one](thread:1)\n\nTwo.\n\nThree.\n\n",
    );
    kindMarkdown.renders.length = 0;
    for (const word of ["Four ", "[five](thread:5) ", "six ", "seven"]) kindMarkdown.append(word);
    return [...new Set(kindMarkdown.renders)];
  });
  expect(renders).toEqual(["thread:5"]);
  await expect(page.getByRole("link", { name: "one" })).toHaveAttribute("href", "/threads/1");
});

test("a table copied as HTML keeps safe URLs only", async ({ page, context, browserName }) => {
  await allowClipboard(context, browserName);
  await open(page, "table");
  await page
    .locator('[data-slot="kind-markdown-table"] td')
    .first()
    .evaluate((cell) => {
      cell.innerHTML =
        '<a href="javascript:alert(1)">a</a><a href="https://example.com/b">b</a><img src="data:text/html,c" alt="c"><img src="/d.svg" alt="d"><template><b>e</b></template>';
    });
  await page.getByRole("button", { name: "Copy as", exact: true }).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: "Copy as HTML" }).press("Enter");
  await expect
    .poll(() => readClipboard(page, browserName))
    .toContain(
      '<td><a>a</a><a href="https://example.com/b">b</a><img alt="c"><img src="/d.svg" alt="d"></td>',
    );
});

test("a function component may wrap its last element, and a link keeps its unchanged image", async ({
  page,
}, testInfo) => {
  test.skip(!isWebElements(testInfo), "Only Web Components pass `current`");
  await open(page, "components");
  const result = await page.evaluate(async () => {
    type Make = (props: { href?: string; children: Node[] }, current?: Element) => Element;
    const view = document.querySelector("[data-slot=kind-markdown]") as HTMLElement & {
      components: Record<string, Make>;
    };
    const frame = () => new Promise(requestAnimationFrame);
    const show = (source: string) => {
      view.setAttribute("source", source);
      return frame();
    };
    const image = () => document.createElement("img");
    const wrap: Make = (_, current) => {
      const figure = document.createElement("figure");
      figure.append(current ?? image());
      return figure;
    };
    const link: Make = ({ href, children }, current) => {
      const a = (current as HTMLAnchorElement) ?? document.createElement("a");
      a.href = href ?? "";
      a.replaceChildren(...children);
      return a;
    };
    view.components = { image: wrap };
    await show("![a](/a.svg)\n\nafter");
    await show("![a](/b.svg)\n\nafter");
    const wrapped = view.querySelectorAll("figure figure img").length;
    const text = view.textContent;
    view.components = { link, image };
    await show("[![a](/a.svg)](/one)");
    const [anchor, picture] = [view.querySelector("a"), view.querySelector("img")];
    await show("[![a](/a.svg)](/two)");
    const kept = !!picture && view.querySelector("a") === anchor && view.querySelector("img") === picture;
    view.components = { link, image: () => document.createElement("picture") };
    await frame();
    return { wrapped, text, kept, swapped: view.querySelectorAll("a > picture").length };
  });
  expect(result).toEqual({ wrapped: 1, text: "after", kept: true, swapped: 1 });
});
