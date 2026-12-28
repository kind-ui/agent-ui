import { expect, type Page, test } from "@playwright/test";
import { layerOf } from "../layer.js";

// Wave 7 spec §4: one component for one file or a run's changes. Keep and Undo judge edits already applied.

const recordAnnouncements = (page: Page) =>
  page.addInitScript(() => {
    const announced: string[] = [];
    Object.assign(window, { kindAnnounced: announced });
    new MutationObserver((mutations) => {
      for (const { target } of mutations)
        if (target instanceof Element && target.closest("[data-ui-sdk-announcer]") && target.textContent)
          announced.push(target.textContent);
    }).observe(document, { childList: true, subtree: true, characterData: true });
  });

const announced = (page: Page) =>
  page.evaluate(() => (window as unknown as { kindAnnounced: string[] }).kindAnnounced);

type Handle = {
  calls: { action: string; path?: string; change?: number; reason: string; source: string }[];
  resolve(): void;
  reject(): void;
  decide(path: string, decision: string, change?: number): void;
  opens: { open: string[]; reason: string }[];
};
const host = <T>(page: Page, run: (handle: Handle) => T) =>
  page.evaluate(
    (source) =>
      new Function("handle", `return (${source})(handle)`)(
        (window as unknown as { kindDiff: Handle }).kindDiff,
      ) as T,
    run.toString(),
  );

const SIGN_IN = "src/lib/auth/sign-in.ts";
const SESSION = "src/lib/auth/session.ts";

test("unified and split diffs draw the addition and removal signs", async ({ page }) => {
  await page.goto("/?c=diff&case=view");
  for (const layout of ["unified", "split"]) {
    if (layout === "split") await page.getByRole("button", { name: "Split view" }).click();
    for (const [kind, sign] of [
      ["remove", "\u2212"],
      ["add", "+"],
    ]) {
      const side = layout === "split" ? "[data-side]" : ":not([data-side])";
      const slot = layout === "split" ? "code" : "sign";
      const cell = page.locator(`${side}[data-kind="${kind}"] > [data-slot="kind-diff-${slot}"]`).first();
      await expect
        .poll(() => cell.evaluate((el) => getComputedStyle(el, "::before").content))
        .toContain(JSON.stringify(sign));
    }
  }
});

test("changed rows expose Added and Removed in the accessibility tree", async ({ page }) => {
  await page.goto("/?c=diff&case=all");
  const rows = page.locator('#ready [data-slot="kind-diff-line"]');
  await expect(rows.filter({ has: page.locator("ins") }).first()).toMatchAriaSnapshot(`
    - row /Added:/
  `);
  await expect(rows.filter({ has: page.locator("del") }).first()).toMatchAriaSnapshot(`
    - row /Removed:/
  `);
});

test("the summary, file rows and change headers say what changed in words", async ({ page }) => {
  await page.goto("/?c=diff&case=all");
  const ready = page.locator("#ready");
  await expect(ready).toHaveRole("region");
  await expect(ready).toHaveAccessibleName("Changes");
  await expect(ready.getByRole("heading", { level: 3 })).toHaveText("4 files changed");
  await expect(ready.locator('[data-slot="kind-diff-summary-counts"]')).toContainText(
    "119 additions, 8 deletions",
  );
  await expect(ready.getByRole("button", { name: `${SIGN_IN} 3 additions, 2 deletions` })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(ready.getByRole("button", { name: `${SESSION} Added 38 additions` })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  await expect(ready.getByText("from src/lib/crypto/password.ts")).toBeAttached();
  // Change headers read in words, never `@@`.
  await expect(ready.getByRole("row", { name: /Change 1 of 2 · line 18/ })).toBeVisible();
  // Column headers for screen readers, and lines as `ins` and `del` with hidden words.
  await expect(ready.getByRole("columnheader")).toHaveText(["Old line", "New line", "Change", "Code"]);
  await expect(ready.locator("ins").first()).toBeVisible();
  await expect(
    ready
      .locator('[data-slot="kind-diff-code"]')
      .filter({ has: page.locator("del") })
      .first(),
  ).toContainText("Removed:");
  // Numbers and signs come from attributes, so a copy holds only code.
  const number = ready.locator('[data-slot="kind-diff-new-number"][data-line="19"]').first();
  await expect(number).toHaveText("");
  await expect(
    ready.getByRole("button", { name: "Show 17 lines, unchanged lines before change 1" }),
  ).toBeVisible();

  const partly = page.locator("#partly");
  await expect(partly.locator('[data-slot="kind-diff-summary-progress"]')).toHaveText("1 of 4 reviewed");
  await expect(partly.locator('[data-slot="kind-diff-change-outcome"]').first()).toHaveText("Undone");
  await expect(partly.locator('[data-slot="kind-diff-line"][data-undone]').first()).toBeAttached();
  await expect(partly.locator('[data-slot="kind-diff-file-outcome"]:visible').first()).toHaveText("Kept");

  const reviewed = page.locator("#reviewed");
  await expect(reviewed.getByRole("heading")).toHaveText("All changes reviewed");
  await expect(reviewed.locator('[data-slot="kind-diff-summary-outcome"]')).toHaveText("3 kept, 1 undone");
  await expect(reviewed.getByRole("button", { name: "Keep all" })).toHaveCount(0);

  const streaming = page.locator("#streaming");
  await expect(streaming.getByRole("heading")).toHaveText("Editing 2 files");
  await expect(streaming.getByRole("button", { name: /^Keep/ })).toHaveCount(0);
  await expect(streaming.locator('[data-slot="kind-diff-file-mark"][data-status="running"]')).toBeVisible();

  // One file: no summary, and the region is named by its path.
  await expect(page.locator("#single")).toHaveAccessibleName("package.json");
  await expect(page.locator('#single [data-slot="kind-diff-summary"]')).toBeHidden();
  await expect(page.locator("#binary").getByText("Binary file, not shown")).toBeVisible();
});

test("Keep shows Keeping… in place, locks until the host decides, then says Kept and keeps focus", async ({
  page,
}) => {
  await recordAnnouncements(page);
  await page.goto("/?c=diff&case=live");
  const keep = page.getByRole("button", { name: `Keep ${SESSION}` });
  await keep.focus();
  await page.keyboard.press("Enter");
  const outcome = page.locator('[data-slot="kind-diff-file-outcome"]').filter({ hasText: "Keeping…" });
  await expect(outcome).toBeFocused();
  expect(await host(page, (handle) => handle.calls)).toEqual([
    { action: "keep", path: SESSION, reason: "keep-press", source: "keyboard" },
  ]);
  // Resolved, it stays locked until the host reports the decision.
  await host(page, (handle) => handle.resolve());
  await expect(outcome).toHaveText("Keeping…");
  await host(page, (handle) => handle.decide("src/lib/auth/session.ts", "kept"));
  await expect(
    page.locator('[data-slot="kind-diff-file-outcome"]').filter({ hasText: "Kept" }),
  ).toBeFocused();
  await expect(page.locator('[data-slot="kind-diff-summary-progress"]')).toHaveText("1 of 4 reviewed");
  await expect.poll(() => announced(page)).toContain("Kept session.ts");
});

test("a failed Undo says so beside the row's buttons, which stay", async ({ page }) => {
  await page.goto("/?c=diff&case=live");
  await page.getByRole("button", { name: `Undo ${SESSION}` }).click();
  await host(page, (handle) => handle.reject());
  await expect(page.locator('[data-slot="kind-diff-file-error"]:not([hidden])')).toHaveText(
    "Couldn't undo session.ts",
  );
  await expect(page.getByRole("button", { name: `Undo ${SESSION}` })).toBeAttached();
});

test("a change has its own Keep and Undo, and an undone change dims in place", async ({ page }) => {
  await page.goto("/?c=diff&case=live");
  const header = page.getByRole("row", { name: /Change 2 of 2/ });
  await header.hover();
  await header.getByRole("button", { name: "Undo change 2" }).click();
  expect(await host(page, (handle) => handle.calls.at(-1))).toMatchObject({
    action: "undo",
    path: SIGN_IN,
    change: 1,
  });
  await host(page, (handle) => {
    handle.resolve();
    handle.decide("src/lib/auth/sign-in.ts", "undone", 1);
  });
  await expect(header.locator('[data-slot="kind-diff-change-outcome"]')).toHaveText("Undone");
  await expect(page.locator('[data-slot="kind-diff-line"][data-undone]').first()).toBeAttached();
});

test("Undo all asks first, in place, and Cancel takes focus", async ({ page }) => {
  await page.goto("/?c=diff&case=live");
  await page.getByRole("button", { name: "Undo all" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Undo all 4 files?")).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  expect(await host(page, (handle) => handle.calls.length)).toBe(0);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Undo all" })).toBeFocused();

  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Undo all" }).last().click();
  expect(await host(page, (handle) => handle.calls)).toEqual([
    { action: "undo", reason: "undo-press", source: "mouse" },
  ]);
  await expect(page.locator('[data-slot="kind-diff-undo-all-confirm"]')).toHaveAttribute("data-pending", "");
  await expect(
    page.locator('[data-slot="kind-diff-file-outcome"]').filter({ hasText: "Undoing…" }),
  ).toHaveCount(4);
  await host(page, (handle) => {
    handle.resolve();
    for (const path of [
      "src/lib/auth/sign-in.ts",
      "src/lib/auth/session.ts",
      "src/routes/(app)/settings/security/page.tsx",
      "src/lib/auth/password.ts",
    ])
      handle.decide(path, "undone");
  });
  await expect(page.getByRole("heading")).toHaveText("All changes reviewed");
  await expect(page.locator('[data-slot="kind-diff-summary-outcome"]')).toHaveText("4 undone");
  await expect(page.locator('[data-slot="kind-diff-summary-outcome"]')).toBeFocused();
});

test("file rows are one roving group; K keeps and U undoes the focused row", async ({ page }) => {
  await page.goto("/?c=diff&case=live");
  const first = page.getByRole("button", { name: new RegExp(`^${SIGN_IN}`) });
  await first.focus();
  await page.keyboard.press("ArrowDown");
  const second = page.getByRole("button", { name: new RegExp(`^${SESSION}`) });
  await expect(second).toBeFocused();
  await page.keyboard.press("End");
  await expect(page.getByRole("button", { name: /^src\/lib\/auth\/password\.ts/ })).toBeFocused();
  await page.keyboard.press("Home");
  await expect(first).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(first).toHaveAttribute("aria-expanded", "false");
  expect(await host(page, (handle) => handle.opens.at(-1))).toEqual({ open: [], reason: "trigger-press" });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("k");
  expect(await host(page, (handle) => handle.calls.at(-1))).toMatchObject({
    action: "keep",
    path: SESSION,
    reason: "shortcut",
  });
});

test("Show 17 lines opens a collapsed run below it, and find in page opens it too", async ({ page }) => {
  await page.goto("/?c=diff&case=live");
  const lines = page.locator('[data-slot="kind-diff-line"]');
  const before = await lines.count();
  await page.getByRole("button", { name: /^Show 17 lines/ }).click();
  await expect(lines).toHaveCount(before + 16);
  await expect(page.locator('[data-slot="kind-diff-new-number"][data-line="1"]').first()).toBeVisible();
});

test("a file without line numbers writes none, and its columns take no room", async ({ page }) => {
  await page.goto("/?c=diff&case=no-line-numbers");
  const viewport = page.locator('[data-slot="kind-diff-viewport"]');
  await expect(viewport).not.toHaveAttribute("data-line-numbers");
  await expect(page.getByRole("row", { name: /^Change 1 of 2 Undo/ })).toBeVisible();
  await expect(page.locator('[data-slot="kind-diff-line"]')).toHaveCount(6);
  await expect(page.locator("[data-line]")).toHaveCount(0);
  await expect(page.getByRole("rowheader")).toHaveCount(0);
  const widths = await page
    .locator('[data-slot="kind-diff-line"]')
    .first()
    .locator(':scope > :is([data-slot="kind-diff-old-number"], [data-slot="kind-diff-new-number"])')
    .evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().width));
  expect(widths).toEqual([0, 0]);
  // A copied line holds its code, never a number.
  const copied = await page
    .locator('[data-slot="kind-diff-line"][data-kind="add"]')
    .first()
    .evaluate((line) => {
      getSelection()?.selectAllChildren(line);
      return getSelection()?.toString() ?? "";
    });
  expect(copied).toContain('if (!user) return { ok: false, reason: "unknown-user" };');
  expect(copied).not.toMatch(/\d/);
});

test("a streamed patch follows its end and waits for the counts and decisions", async ({ page }) => {
  await page.goto("/?c=diff&case=stream");
  await expect(page.getByRole("heading")).toHaveText("Editing 2 files");
  await expect(page.getByRole("button", { name: "Keep all" })).toHaveCount(0);
  const rows = page.locator('[data-slot="kind-diff-file"]').nth(1).locator('[data-slot="kind-diff-line"]');
  await expect(rows).toHaveCount(4);
  await host(page, (handle) =>
    (handle as unknown as { setFiles(files: unknown[]): void }).setFiles([
      { path: "src/lib/auth/sign-in.ts", before: "a\n", after: "b\n" },
      {
        path: "src/lib/auth/session.ts",
        status: "added",
        patch: `--- /dev/null\n+++ b/src/lib/auth/session.ts\n@@ -0,0 +1,3 @@\n+a\n+b\n+c\n`,
      },
    ]),
  );
  await expect(page.getByRole("heading")).toHaveText("2 files changed");
  await expect(page.getByRole("button", { name: "Keep all" })).toBeVisible();
});

test("at 390 px Keep and Undo are icon buttons named by the path, and paths lose their start", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/?c=diff&case=live");
  const keep = page.getByRole("button", { name: "Keep src/routes/(app)/settings/security/page.tsx" });
  await expect(keep).toBeVisible();
  const box = await keep.boundingBox();
  expect(box?.width).toBeLessThan(40);
  const path = page.locator('[data-slot="kind-diff-file-path"]').nth(2);
  expect(await path.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await path.evaluate((el) => getComputedStyle(el).direction)).toBe("rtl");
});

// The view and long files. `?case=view` shows a file of `?lines=`, 5,000 unless it says.

const viewport = (page: Page) => page.locator('#view [data-slot="kind-diff-viewport"]').first();
const rows = (page: Page) => page.locator('#view [data-slot="kind-diff-table"] > [role="row"]');
const requests = (page: Page) =>
  page.evaluate(() => (window as unknown as { kindDiffView: { requests: number[] } }).kindDiffView.requests);
/** The text of the row at the top of the viewport. */
const topRow = (page: Page) =>
  viewport(page).evaluate((el) => {
    const { top } = el.getBoundingClientRect();
    const row = [...el.querySelectorAll('[data-slot="kind-diff-table"] > [role="row"]')]
      .filter((each) => each.getBoundingClientRect().bottom > top + 1)
      .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      .find((each) => !each.matches('[data-slot="kind-diff-head"]'));
    return row?.querySelector('[data-slot="kind-diff-code"]')?.textContent ?? row?.textContent;
  });

test("a file of 50,000 lines draws and highlights only the lines in view, and says where they are", async ({
  page,
}) => {
  await page.goto("/?c=diff&case=view&file=long&lines=50000");
  const table = page.getByRole("table", { name: "src/generated.ts" });
  await expect(table).toHaveAttribute("aria-rowcount", "50001");
  await expect(rows(page).nth(1)).toHaveAttribute("aria-rowindex", "2");
  await expect(rows(page).nth(1).locator("[style*=color]").first()).toHaveText("const");
  await viewport(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
  const last = page.getByRole("row", { name: "50000 Added: const row50000 = 50000;" });
  await expect(last).toBeInViewport();
  await expect(last.locator("[style*=color]")).toHaveText("const");
  expect(await rows(page).count()).toBeLessThan(80);
  expect(Math.max(...(await requests(page)))).toBeLessThanOrEqual(600);
  expect((await requests(page)).length).toBeLessThan(10);
});

test("a focused control stays in the page while its row scrolls away", async ({ page }) => {
  await page.goto("/?c=diff&case=view&review");
  const show = page.getByRole("button", { name: "Show 46 lines, unchanged lines before change 1" });
  await show.focus();
  await viewport(page).evaluate((el) => el.scrollTo(0, el.scrollHeight / 2));
  await expect(page.getByRole("row", { name: /Change 50 of 100/ })).toBeAttached();
  await expect(show).toBeFocused();
  await viewport(page).evaluate((el) => el.scrollTo(0, 0));
  await show.press("Enter");
  // Its button leaves with the run, so focus moves to the lines.
  await expect(page.getByRole("row", { name: /value1 = / })).toBeVisible();
  await expect(viewport(page)).toBeFocused();
});

test("find in page reaches a line that isn't drawn", async ({ page }) => {
  await page.goto("/?c=diff&case=view&file=long&lines=1000");
  await expect(rows(page).nth(1)).toBeVisible();
  const text = viewport(page).getByText("const row900 = 900;", { exact: true });
  await expect(text).toHaveAttribute("hidden", "until-found");
  // What the browser does with a match: it fires `beforematch` on the element, then shows it.
  await text.evaluate((el) => el.dispatchEvent(new Event("beforematch", { bubbles: true })));
  const row = page.getByRole("row", { name: "900 Added: const row900 = 900;" });
  await expect(row).toBeInViewport();
  await expect(row).toHaveAttribute("data-found", "");
});

test("find in page opens a folded run that isn't drawn", async ({ page }) => {
  await page.goto("/?c=diff&case=view");
  await expect(rows(page).nth(1)).toBeVisible();
  const text = viewport(page).locator('[hidden="until-found"]').filter({ hasText: "value3525 =" }).last();
  await text.evaluate((el) => el.dispatchEvent(new Event("beforematch", { bubbles: true })));
  await expect(page.getByRole("row", { name: /value3504 = / })).toBeInViewport();
});

test("the toggles in a single file's row change the view, clear of its Keep and Undo", async ({ page }) => {
  await page.goto("/?c=diff&case=single");
  const tools = page.getByRole("group", { name: "View" });
  for (const name of ["Ignore whitespace", "Wrap lines", "Split view"]) {
    await tools.getByRole("button", { name }).click();
    await expect(tools.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
  }
  expect(await host(page, (handle) => handle.calls.length)).toBe(0);
});

test("changing the view of a long file overlaps no rows and keeps the reader's line, wherever it is", async ({
  page,
}) => {
  await page.goto("/?c=diff&case=view&layout=split");
  const toggle = (name: string) => page.getByRole("button", { name }).click();
  const overlap = () =>
    viewport(page).evaluate((el) => {
      const boxes = [...el.querySelectorAll('[data-slot="kind-diff-table"] > [aria-rowindex]')]
        .map((row) => row.getBoundingClientRect())
        .sort((a, b) => a.top - b.top);
      return boxes.some((box, i) => box.bottom > (boxes[i + 1]?.top ?? Number.POSITIVE_INFINITY) + 1);
    });
  await expect(page.locator('[data-slot="kind-diff-pair"]').first()).toBeVisible();
  await toggle("Ignore whitespace");
  await expect.poll(overlap).toBe(false);
  // At the end, where the other layout is taller overall and its rows shorter, so the line stays in view but not on
  // top. Wrapped rows grow as they're measured, which moves the end.
  await expect
    .poll(() =>
      viewport(page).evaluate((el) => {
        const left = el.scrollHeight - el.clientHeight - el.scrollTop;
        el.scrollTo(0, el.scrollHeight);
        return left < 2;
      }),
    )
    .toBe(true);
  await expect(page.getByRole("row", { name: /value4947 / })).toBeInViewport();
  await toggle("Split view");
  await expect(page.locator('[data-slot="kind-diff-pair"]')).toHaveCount(0);
  await expect(page.getByRole("row", { name: /value4947 / })).toBeInViewport();
  // An added line, which the split layout draws beside the removed one.
  await viewport(page).evaluate((el) => el.scrollTo(0, 20000));
  const added = page.getByRole("row", { name: /Added: export const value4100 / });
  await added.evaluate((row) => {
    const scroller = row.closest('[data-slot="kind-diff-viewport"]') as HTMLElement;
    scroller.scrollTop += row.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
  });
  await expect.poll(() => topRow(page)).toContain("value4100");
  await toggle("Split view");
  await expect.poll(() => topRow(page)).toContain("value4100");
});

test("the split layout pairs lines, keeps the reader's place, and always wraps", async ({ page }) => {
  await page.goto("/?c=diff&case=view");
  await viewport(page).evaluate((el) => el.scrollTo(0, 20000));
  await expect(page.getByRole("row", { name: /Change 82 of 100/ })).toBeAttached();
  const top = await topRow(page);
  const tools = page.getByRole("group", { name: "View" });
  const split = tools.getByRole("button", { name: "Split view" });
  await expect(split).toHaveAttribute("aria-pressed", "false");
  await split.click();
  await expect(split).toHaveAttribute("aria-pressed", "true");
  await expect(split).toBeFocused();
  await expect(tools.getByRole("button", { name: "Wrap lines" })).toBeHidden();
  await expect.poll(() => topRow(page)).toBe(top);
  await expect(page.locator("#view").getByRole("columnheader")).toHaveText([
    "Old line",
    "Old code",
    "New line",
    "New code",
  ]);
  const edited = page.getByRole("row", { name: /Removed: export const value4100 .*Added: / });
  await edited.scrollIntoViewIfNeeded();
  const sides = edited.locator('[data-slot="kind-diff-line"]');
  const [old, added] = [await sides.nth(0).boundingBox(), await sides.nth(1).boundingBox()];
  expect(old?.y).toBe(added?.y);
  expect(added?.x).toBeGreaterThan(old?.x ?? 0);
  expect(await viewport(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await split.click();
  await expect(edited).toBeHidden();
  expect(
    await page.evaluate(
      () => (window as unknown as { kindDiffView: { views: unknown[] } }).kindDiffView.views,
    ),
  ).toEqual([
    { layout: "split", wrap: false, ignoreWhitespace: false },
    { layout: "unified", wrap: false, ignoreWhitespace: false },
  ]);
});

test("a Diff without room for two sides stays unified, and splits once it has it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/?c=diff&case=view&file=spacing&layout=split");
  await expect(page.locator('[data-slot="kind-diff-pair"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Split view" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Wrap lines" })).toBeVisible();
  await page.setViewportSize({ width: 1000, height: 844 });
  await expect(page.locator('[data-slot="kind-diff-pair"]').first()).toBeVisible();
});

test("wrapped, a long line takes the lines it needs and nothing scrolls sideways", async ({ page }) => {
  await page.goto("/?c=diff&case=view&file=long&lines=1000");
  const long = page.getByRole("row", { name: /const row3 = / });
  const height = () => long.evaluate((el) => el.getBoundingClientRect().height);
  const sideways = () => viewport(page).evaluate((el) => el.scrollWidth > el.clientWidth);
  await expect(long).toBeVisible();
  const line = await height();
  expect(await sideways()).toBe(true);
  await page.getByRole("button", { name: "Wrap lines" }).click();
  await expect.poll(height).toBeGreaterThan(line * 2);
  expect(await sideways()).toBe(false);
  // The rows after it start where it ends.
  const next = page.getByRole("row", { name: "4 Added: const row4 = 4;" });
  await expect
    .poll(async () => {
      const [a, b] = [await long.boundingBox(), await next.boundingBox()];
      return Math.round((b?.y ?? 0) - (a?.y ?? 0) - (a?.height ?? 0));
    })
    .toBe(0);
});

test("with whitespace ignored, moved lines read as unchanged and the counts stay the change's", async ({
  page,
}) => {
  await page.goto("/?c=diff&case=view&file=spacing&review");
  const view = page.locator("#view");
  await expect(view.locator("del")).toHaveCount(4);
  await page.getByRole("button", { name: "Ignore whitespace" }).click();
  await expect(view.locator("del")).toHaveCount(1);
  await expect(view.locator("ins")).toHaveCount(3);
  await expect(view.getByRole("row", { name: /Change 2 of 2 · line 16 · only spacing/ })).toBeVisible();
  await expect(view.locator('[data-slot="kind-diff-file-counts"]')).toContainText("6 additions, 4 deletions");
});

test("on Web Components, a Diff put back in the page later keeps the view a person picked", async ({
  page,
}, testInfo) => {
  test.skip(layerOf(testInfo) !== "web", "other layers unmount");
  await page.goto("/?c=diff&case=view&file=spacing");
  const split = page.getByRole("button", { name: "Split view" });
  await split.click();
  await page.locator("#view").evaluate(async (el) => {
    const parent = el.parentElement as HTMLElement;
    el.remove();
    await new Promise((resolve) => setTimeout(resolve, 50));
    parent.append(el);
  });
  await expect(split).toHaveAttribute("aria-pressed", "true");
});

type CommentHandle = {
  calls: {
    path: string;
    side: string;
    line: number;
    startLine?: number;
    threadId?: string;
    body: string;
    reason: string;
  }[];
  resolves: { threadId: string; resolved: boolean; reason: string }[];
  resolve(): void;
  reject(): void;
};
const comments = <T>(page: Page, run: (handle: CommentHandle) => T) =>
  page.evaluate(
    (source) =>
      new Function("handle", `return (${source})(handle)`)(
        (window as unknown as { kindDiffComments: CommentHandle }).kindDiffComments,
      ) as T,
    run.toString(),
  );

test.describe("inline comments", () => {
  test.beforeEach(async ({ page }) => {
    await recordAnnouncements(page);
    await page.goto("/?c=diff&case=comments");
    await expect(page.locator('[data-slot="kind-diff-thread"]').first()).toBeVisible();
  });

  test("threads sit under their lines, a resolved one folds, and one whose line left shows first", async ({
    page,
  }) => {
    const toggles = page.locator('[data-slot="kind-diff-thread-toggle"]');
    await expect(toggles).toHaveCount(3);
    await expect(toggles.nth(0)).toContainText("Line 400");
    await expect(toggles.nth(0)).toContainText("Outdated");
    const open = page.getByRole("button", { name: /^Line 21\b/ });
    await expect(open).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.locator(`[data-slot="kind-diff-comment"]`).filter({ hasText: "the form shows a sign-up link" }),
    ).toBeVisible();
    const resolved = page.getByRole("button", { name: /^Old line 22\b.*Resolved/ });
    await expect(resolved).toHaveAttribute("aria-expanded", "false");
    await resolved.click();
    await expect(resolved).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText("wasn't constant time")).toBeVisible();
  });

  test("a line's comment button opens the composer, and the comment waits for the host", async ({ page }) => {
    await page.getByRole("button", { name: "Comment on line 22" }).click();
    const box = page.getByRole("textbox", { name: "Comment on line 22" });
    await expect(box).toBeFocused();
    await box.fill("Check the hash `algorithm` too.");
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(page.getByRole("button", { name: "Sending…" })).toBeVisible();
    expect(await comments(page, (handle) => handle.calls)).toEqual([
      expect.objectContaining({
        path: SIGN_IN,
        side: "new",
        line: 22,
        body: "Check the hash `algorithm` too.",
        reason: "shortcut",
      }),
    ]);
    await comments(page, (handle) => handle.resolve());
    await expect(box).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Line 22\b/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Comment on line 22" })).toBeFocused();
    await expect.poll(() => announced(page)).toContain("Comment added");
  });

  test("a file header comment submits without a line and renders Markdown", async ({ page }) => {
    const trigger = page.getByRole("button", { name: `Comment on ${SIGN_IN}`, exact: true });
    await trigger.click();
    const box = page.getByRole("textbox", { name: "Comment on file" });
    await expect(box).toBeFocused();
    await box.fill("Check the **whole file**.");
    await page.getByRole("button", { name: "Comment", exact: true }).click();
    expect(await comments(page, (handle) => handle.calls)).toEqual([
      { path: SIGN_IN, body: "Check the **whole file**.", reason: "comment-press", source: "mouse" },
    ]);
    await comments(page, (handle) => handle.resolve());
    await expect(
      page.locator('[data-slot="kind-diff-comment"] strong', { hasText: "whole file" }),
    ).toBeVisible();
    await expect(trigger).toBeFocused();
  });

  test("Shift+Enter on a line takes the lines from the one before, from the keyboard", async ({ page }) => {
    await page.getByRole("button", { name: "Comment on line 18" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("textbox", { name: "Comment on line 18" })).toBeFocused();
    // Back to the lines with the composer still open, which keeps line 18 picked.
    await page.keyboard.press("Shift+Tab");
    await expect(page.getByRole("button", { name: "Comment on line 18" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("button", { name: "Comment on line 20" })).toBeFocused();
    await page.keyboard.press("Shift+Enter");
    const box = page.getByRole("textbox", { name: "Comment on lines 18 to 20" });
    await expect(box).toBeFocused();
    await box.fill("These three.");
    await page.getByRole("button", { name: "Comment", exact: true }).click();
    expect(await comments(page, (handle) => handle.calls)).toEqual([
      expect.objectContaining({ side: "new", startLine: 18, line: 20, reason: "comment-press" }),
    ]);
  });

  test("Shift+ArrowDown picks the lines it moves over, and Enter comments on them", async ({ page }) => {
    await page.getByRole("button", { name: "Comment on line 18" }).focus();
    await page.keyboard.press("Shift+ArrowDown");
    await page.keyboard.press("Shift+ArrowDown");
    await expect(page.getByRole("button", { name: "Comment on line 20" })).toBeFocused();
    await expect(page.locator('[data-slot="kind-diff-line-comment"][aria-pressed="true"]')).toHaveCount(3);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("textbox", { name: "Comment on lines 18 to 20" })).toBeFocused();
  });

  test("a reply that fails keeps its text, and Resolve folds the thread onto its title", async ({ page }) => {
    const thread = page.locator('[data-slot="kind-diff-thread"]').filter({ hasText: "Line 21" });
    await thread.getByRole("button", { name: "Reply" }).click();
    const box = page.getByRole("textbox", { name: "Reply on line 21" });
    await box.fill("Agreed.");
    await page.keyboard.press("ControlOrMeta+Enter");
    expect(await comments(page, (handle) => handle.calls[0]?.threadId)).toBe("unknown-user");
    await comments(page, (handle) => handle.reject());
    await expect(page.getByText("Couldn't add comment")).toBeVisible();
    await expect(box).toHaveValue("Agreed.");
    await page.keyboard.press("Escape");
    await thread.getByRole("button", { name: "Resolve" }).click();
    expect(await comments(page, (handle) => handle.resolves)).toEqual([
      { threadId: "unknown-user", resolved: true, reason: "resolve-press" },
    ]);
    const toggle = page.getByRole("button", { name: /^Line 21\b/ });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();
  });
});

test("a 5,000-line file with comments draws a comment button only on the lines in view", async ({ page }) => {
  const measure = async (comment: boolean) => {
    const start = Date.now();
    await page.goto(`/?c=diff&case=large&lines=5000${comment ? "&comment" : ""}`);
    await expect(page.locator('[data-slot="kind-diff-line"]').first()).toBeVisible();
    if (comment) await expect(page.locator('[data-slot="kind-diff-line-comment"]').first()).toBeAttached();
    return {
      ms: Date.now() - start,
      nodes: await page.evaluate(() => document.querySelectorAll("#large *").length),
      buttons: await page.locator('[data-slot="kind-diff-line-comment"]').count(),
      lines: await page.locator('[data-slot="kind-diff-line"]').count(),
    };
  };
  const without = await measure(false);
  const withComments = await measure(true);
  test
    .info()
    .annotations.push({ type: "5,000 lines", description: JSON.stringify({ without, withComments }) });
  expect(without.buttons).toBe(0);
  expect(withComments.buttons).toBeGreaterThan(0);
  expect(withComments.buttons).toBeLessThanOrEqual(withComments.lines);
  expect(withComments.lines).toBeLessThan(200);
  expect(withComments.nodes - without.nodes).toBeLessThanOrEqual(withComments.lines * 2);
});
