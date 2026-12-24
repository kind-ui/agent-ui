import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { layerOf } from "../layer.js";

// Wave 8 spec §2.2, D6, D7 and D9: a run's files beside the selected file's Diff.

type Handle = {
  calls: { action: string; path?: string; change?: number; reason: string; source: string }[];
  resolve(): void;
  decide(path: string, decision: string, change?: number): void;
  setFiles(files: { path: string; before: string; after: string }[]): void;
};
type Fixture = {
  kindDiff: Handle;
  kindLog: { selected: string[] };
  agent: { act(input: unknown): Promise<{ ok: boolean; error?: { message: string } }> };
};

const SIGN_IN = "src/lib/auth/sign-in.ts";
const SESSION = "src/lib/auth/session.ts";
const PASSWORD = "src/lib/auth/password.ts";
const PAGE = "src/routes/(app)/settings/security/page.tsx";

const review = (page: Page) => page.getByRole("region", { name: "Review changes" });
const tree = (page: Page) => page.getByRole("tree", { name: "Changed files" });
const row = (page: Page, name: string) => tree(page).getByRole("treeitem", { name: new RegExp(`^${name}`) });
// The row's label: a folder's treeitem holds its open group, whose middle a click on the item would land in.
const label = (page: Page, name: string) => row(page, name).locator('[data-slot="tree-label"]').first();
const shown = (page: Page) =>
  review(page).locator('[data-slot$="diff-file-trigger"] [data-slot$="diff-file-path"]');
const log = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindLog.selected);
const calls = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindDiff.calls);
const handle = (page: Page, run: "resolve") =>
  page.evaluate((name) => (window as unknown as Fixture).kindDiff[name](), run);
const decide = (page: Page, path: string, decision: string) =>
  page.evaluate(({ path, decision }) => (window as unknown as Fixture).kindDiff.decide(path, decision), {
    path,
    decision,
  });
const act = (page: Page, ref: string, action: string, args: unknown[] = []) =>
  page.evaluate(
    ([target, name, values]) =>
      (window as unknown as Fixture).agent.act({ steps: [{ ref: target, action: name, args: values }] }),
    [ref, action, args] as const,
  );

const open = async (page: Page, name = "all") => {
  await page.goto(`/?c=change-review&case=${name}`);
  await expect(shown(page)).toHaveText(SIGN_IN);
};

test("lists every file with its counts beside the first file's Diff, under the run's summary", async ({
  page,
}) => {
  await open(page);
  await expect(review(page)).toHaveAttribute("aria-keyshortcuts", "] [");
  await expect(row(page, "sign-in.ts")).toHaveAccessibleName("sign-in.ts 3 additions, 2 deletions modified");
  await expect(row(page, "session.ts")).toHaveAccessibleName("session.ts 38 additions added");
  await expect(row(page, "sign-in.ts")).toHaveAttribute("aria-selected", "true");
  // Every folder starts open, so each file's row shows.
  await expect(row(page, "page.tsx")).toBeVisible();
  await expect(review(page).getByRole("heading", { level: 3 })).toHaveText("5 files changed");
  // Only the selected file's lines render.
  await expect(review(page).locator('[data-slot$="diff-file"]')).toHaveCount(1);
  // Diff's line numbers are generated content in row headers, which axe reads as empty: Diff's own, not this one's.
  const { violations } = await new AxeBuilder({ page })
    .include('[data-change-review-part="root"]')
    .disableRules(["empty-table-header", "label-content-name-mismatch"])
    .analyze();
  expect(violations).toEqual([]);
});

test("a press, or Enter on a row, selects its file; a folder only opens and closes", async ({ page }) => {
  await open(page);
  await label(page, "session.ts").click();
  await expect(shown(page)).toHaveText(SESSION);
  await label(page, "lib").click();
  await expect(row(page, "session.ts")).toBeHidden();
  await expect(shown(page)).toHaveText(SESSION);
  await label(page, "lib").click();
  await row(page, "session.ts").focus();
  await page.keyboard.press("ArrowDown");
  await expect(row(page, "password.ts")).toBeFocused();
  await expect(shown(page)).toHaveText(SESSION);
  await page.keyboard.press("Enter");
  await expect(shown(page)).toHaveText(PASSWORD);
  expect(await log(page)).toEqual([`${SESSION} item-press`, `${PASSWORD} item-press`]);
});

test("] and [ move file to file from the list or the Diff, and focus follows into the new file", async ({
  page,
}) => {
  await open(page);
  await row(page, "sign-in.ts").focus();
  await page.keyboard.press("]");
  await expect(shown(page)).toHaveText(SESSION);
  await expect(row(page, "session.ts")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("[");
  await expect(shown(page)).toHaveText(SIGN_IN);
  // Before the first, `[` goes to the last.
  await page.keyboard.press("[");
  await expect(shown(page)).toHaveText("package.json");
  // From inside the Diff, focus moves to the new file's row.
  await review(page).locator('[data-slot$="diff-file-trigger"]').focus();
  await page.keyboard.press("]");
  await expect(shown(page)).toHaveText(SIGN_IN);
  await expect(review(page).locator('[data-slot$="diff-file-trigger"]')).toBeFocused();
  // `n` and `p` stay unbound.
  await page.keyboard.press("n");
  await page.keyboard.press("p");
  await expect(shown(page)).toHaveText(SIGN_IN);
  expect(await log(page)).toEqual([
    `${SESSION} shortcut`,
    `${SIGN_IN} shortcut`,
    "package.json shortcut",
    `${SIGN_IN} shortcut`,
  ]);
});

test("new files' folders open as they arrive, after the folders of files that left are gone", async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() =>
    (window as unknown as Fixture).kindDiff.setFiles([
      { path: "src/lib/auth/session.ts", before: "a\n", after: "b\n" },
      { path: "lib/cache/store.ts", before: "a\n", after: "b\n" },
    ]),
  );
  await expect(row(page, "store.ts")).toBeVisible();
  // The shown file left, so the list's first file shows.
  await expect(shown(page)).toHaveText(SESSION);
});

test("a selection the host refuses keeps the file that shows", async ({ page }) => {
  await open(page, "refused");
  await label(page, "session.ts").click();
  await page.keyboard.press("]");
  await expect(shown(page)).toHaveText(SIGN_IN);
  await expect(row(page, "sign-in.ts")).toHaveAttribute("aria-selected", "true");
});

test("K and U on a focused change keep or undo it, by path and change", async ({ page }) => {
  await open(page);
  const change = review(page).getByRole("row", { name: /Change 2 of 2/ });
  await change.locator("button").first().focus();
  await page.keyboard.press("k");
  await page.keyboard.press("u");
  expect(await calls(page)).toEqual([
    { action: "keep", path: SIGN_IN, change: 1, reason: "shortcut", source: "keyboard" },
  ]);
});

test("Keep all locks every undecided file, shown or not, until the host reports each", async ({ page }) => {
  await open(page);
  await review(page).getByRole("button", { name: "Keep all" }).click();
  expect(await calls(page)).toEqual([{ action: "keep", reason: "keep-press", source: "mouse" }]);
  await handle(page, "resolve");
  await expect(review(page).locator('[data-slot$="diff-file-outcome"]')).toHaveText("Keeping…");
  // Another file still locked shows Keeping… once selected.
  await page.keyboard.press("]");
  await expect(shown(page)).toHaveText(SESSION);
  await expect(review(page).locator('[data-slot$="diff-file-outcome"]')).toHaveText("Keeping…");
  for (const path of [SIGN_IN, SESSION, PASSWORD, PAGE, "package.json"]) await decide(page, path, "kept");
  await expect(review(page).getByRole("heading", { level: 3 })).toHaveText("All changes reviewed");
  await expect(review(page).locator('[data-slot$="diff-file-outcome"]')).toHaveText("Kept");
});

test("without onKeep and onUndo there are no buttons and K does nothing", async ({ page }) => {
  await open(page, "static");
  await expect(review(page).getByRole("button", { name: /^(Keep|Undo)/ })).toHaveCount(0);
  await review(page).locator('[data-slot$="diff-file-trigger"]').focus();
  await page.keyboard.press("k");
  expect(await calls(page)).toEqual([]);
});

test("at 390 px the list sits above the Diff", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  const list = await review(page).locator('[data-change-review-part="list"]').boundingBox();
  const diff = await review(page).locator('[data-change-review-part="diff"]').boundingBox();
  expect(list && diff && diff.y >= list.y + list.height - 1).toBe(true);
  expect(list && diff && Math.abs(list.width - diff.width) < 1).toBe(true);
});

test("an agent's select, next and previous move as ] and [ do, and its keep reaches the host as a person's", async ({
  page,
}) => {
  await open(page);
  expect((await act(page, "Review changes", "select", [SESSION])).ok).toBe(true);
  await expect(shown(page)).toHaveText(SESSION);
  await expect(row(page, "session.ts")).toHaveAttribute("aria-selected", "true");
  expect((await act(page, "Review changes", "next")).ok).toBe(true);
  await expect(shown(page)).toHaveText(PASSWORD);
  expect((await act(page, "Review changes", "previous")).ok).toBe(true);
  await expect(shown(page)).toHaveText(SESSION);
  expect((await act(page, "Review changes", "select", ["nope.ts"])).ok).toBe(false);
  expect(await log(page)).toEqual([
    `${SESSION} imperative`,
    `${PASSWORD} imperative`,
    `${SESSION} imperative`,
  ]);

  // The bridge waits on the Diff's pending call, which the host settles.
  const kept = act(page, "Changes", "keep", [SESSION]);
  const outcome = review(page).locator('[data-slot$="diff-file-outcome"]');
  await expect(outcome).toHaveText("Keeping…");
  await handle(page, "resolve");
  expect((await kept).ok).toBe(true);
  await open(page);
  await label(page, "session.ts").click();
  await review(page)
    .getByRole("button", { name: `Keep ${SESSION}` })
    .click();
  await expect(outcome).toHaveText("Keeping…");
  expect((await calls(page)).map(({ action, path }) => `${action} ${path}`)).toEqual([`keep ${SESSION}`]);
});

test("a view a person picks holds from one file to the next", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 900 });
  await open(page);
  const split = review(page).getByRole("button", { name: "Split view" });
  await split.click();
  await expect(split).toHaveAttribute("aria-pressed", "true");
  await label(page, "session.ts").click();
  await expect(shown(page)).toHaveText(SESSION);
  await expect(split).toHaveAttribute("aria-pressed", "true");
  await expect(review(page).locator('[data-slot="kind-diff-pair"]').first()).toBeVisible();
});

test("on Web Components, a view change its listener refuses leaves the Diff's lines as they were", async ({
  page,
}, testInfo) => {
  test.skip(layerOf(testInfo) !== "web", "other layers control the Diff's view");
  await page.setViewportSize({ width: 1400, height: 900 });
  await open(page);
  await review(page).evaluate((el) => el.addEventListener("viewchange", (event) => event.preventDefault()));
  const split = review(page).getByRole("button", { name: "Split view" });
  await split.click();
  await expect(split).toHaveAttribute("aria-pressed", "false");
  await expect(review(page).locator('[data-slot="kind-diff-pair"]')).toHaveCount(0);
});
