import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";
import { allowClipboard, readClipboard } from "../clipboard.js";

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
  await page.getByRole("button", { name: "Copy code" }).click();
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
