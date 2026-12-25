import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";
import { allowClipboard, readClipboard } from "../clipboard.js";
import { addTestingKit } from "../ui-sdk-testing.js";

type Fixture = {
  kindHost: { sorts: [string | null, string][] };
  kindTable: {
    sort(id: string, sort: { key: string; direction: string } | null): void;
    edit(id: string, index: number): void;
  };
  agent: { act(call: { steps: { ref: string; action: string; args?: unknown[] }[] }): Promise<unknown> };
};

const table = (page: Page, id = "deploys") => page.locator(`#${id}`);
const sort = (page: Page, name: string, id = "deploys") =>
  table(page, id).getByRole("button", { name, exact: true });
const heading = (page: Page, name: string, id = "deploys") =>
  table(page, id).getByRole("columnheader", { name, exact: true });
const services = (page: Page) => table(page).locator("tbody th").allTextContents();
const sorts = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindHost.sorts.slice());

const load = async (page: Page, name = "all", id = "deploys") => {
  await page.goto(`/?c=data-table&case=${name}`);
  await expect(table(page, id).locator("tbody tr")).not.toHaveCount(0);
};

test("columns read as their kind: numbers formatted and end-aligned, dates in words, links only when safe", async ({
  page,
}) => {
  await load(page);
  const deploys = page.getByRole("table", { name: "Deployments" });
  await expect(deploys).toBeVisible();
  await expect(page.getByRole("group", { name: "Deployments" })).toBeVisible();
  await expect(deploys.getByRole("columnheader")).toHaveText([
    "Service",
    "Region",
    "Requests",
    "Cost",
    "Deployed",
    "Logs",
  ]);
  const api = deploys.getByRole("row").nth(1);
  await expect(api.getByRole("rowheader")).toHaveText("api");
  await expect(api.getByRole("cell")).toHaveText([
    "us-east-1",
    "1,284,000",
    "$412.50",
    "Dec 18, 2026, 9:41 AM",
    "https://logs.example.com/api",
  ]);
  const requests = api.locator('td[data-type="number"]').first();
  await expect(requests).toHaveAttribute("data-align", "end");
  expect(await requests.evaluate((el) => getComputedStyle(el).textAlign)).toBe("end");
  expect(await requests.evaluate((el) => getComputedStyle(el).fontVariantNumeric)).toContain("tabular-nums");
  await expect(api.locator("time")).toHaveAttribute("datetime", "2026-12-18T09:41:00Z");
  await expect(deploys.getByRole("link", { name: "web logs" })).toHaveAttribute(
    "href",
    "https://logs.example.com/web",
  );
  await expect(deploys.getByRole("link", { name: "web logs" })).toHaveAttribute("rel", "noreferrer");
  // An unsafe URL shows as words, not a link.
  await expect(deploys.getByRole("row").nth(3).getByRole("cell").last()).toHaveText("javascript:alert(1)");
  await expect(deploys.getByRole("row").nth(3).getByRole("link")).toHaveCount(0);
  await expect(deploys.getByRole("row").nth(2).getByRole("cell").nth(3)).toHaveText("Dec 2, 2026");
});

test("a comparison is the same table with the items as columns", async ({ page }) => {
  await load(page);
  const plans = page.getByRole("table", { name: "Plans" });
  await expect(plans.getByRole("columnheader")).toHaveText(["Feature", "Starter", "Team", "Enterprise"]);
  await expect(plans.getByRole("rowheader")).toHaveText([
    "Seats",
    "Price per seat",
    "Audit log",
    "Single sign-on",
  ]);
  await expect(plans.getByRole("row", { name: /Single sign-on/ }).getByRole("cell")).toHaveText([
    "No",
    "No",
    "Yes",
  ]);
});

test("a sort button sorts ascending, then descending, then back, and keeps focus", async ({ page }) => {
  await load(page);
  await expect(heading(page, "Requests")).not.toHaveAttribute("aria-sort");
  await sort(page, "Requests").click();
  await expect(heading(page, "Requests")).toHaveAttribute("aria-sort", "ascending");
  await expect(sort(page, "Requests")).toBeFocused();
  expect(await services(page)).toEqual(["worker", "web", "billing", "api"]);
  await page.keyboard.press("Enter");
  await expect(heading(page, "Requests")).toHaveAttribute("aria-sort", "descending");
  await expect(sort(page, "Requests")).toBeFocused();
  expect(await services(page)).toEqual(["api", "billing", "web", "worker"]);
  await page.keyboard.press("Space");
  await expect(heading(page, "Requests")).not.toHaveAttribute("aria-sort");
  await expect(sort(page, "Requests")).toBeFocused();
  expect(await services(page)).toEqual(["api", "web", "worker", "billing"]);
  expect(await sorts(page)).toEqual([
    ["requests ascending", "sort-press"],
    ["requests descending", "sort-press"],
    [null, "sort-press"],
  ]);
});

test("rows without a value sort last either way, and dates sort by when they fall", async ({ page }) => {
  await load(page);
  await sort(page, "Cost").click();
  expect(await services(page)).toEqual(["web", "billing", "api", "worker"]);
  await sort(page, "Cost").click();
  expect(await services(page)).toEqual(["api", "billing", "web", "worker"]);
  await sort(page, "Deployed").click();
  await expect(heading(page, "Cost")).not.toHaveAttribute("aria-sort");
  expect(await services(page)).toEqual(["worker", "web", "api", "billing"]);
});

test("the headings are one Tab stop, and the arrows move between them", async ({ page }) => {
  await load(page);
  await page.locator("body").click({ position: { x: 1, y: 1 } });
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(sort(page, "Service")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(sort(page, "Region")).toBeFocused();
  await page.keyboard.press("End");
  await expect(sort(page, "Logs")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(sort(page, "Service")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(table(page).getByRole("link").first()).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(sort(page, "Service")).toBeFocused();
});

test("an owner that controls the sort keeps it until it sets another", async ({ page }) => {
  await load(page, "owned");
  await expect(heading(page, "Cost")).toHaveAttribute("aria-sort", "descending");
  expect(await services(page)).toEqual(["api", "billing", "web", "worker"]);
  await sort(page, "Cost").click();
  expect(await sorts(page)).toEqual([[null, "sort-press"]]);
  await expect(heading(page, "Cost")).toHaveAttribute("aria-sort", "descending");
  await page.evaluate(() =>
    (window as unknown as Fixture).kindTable.sort("deploys", { key: "service", direction: "ascending" }),
  );
  await expect(heading(page, "Service")).toHaveAttribute("aria-sort", "ascending");
  await expect(heading(page, "Cost")).not.toHaveAttribute("aria-sort");
  expect(await services(page)).toEqual(["api", "billing", "web", "worker"]);
});

test("re-sorting moves the rows and keeps focus on a link among them", async ({ page }) => {
  await load(page, "owned");
  const link = table(page).getByRole("link", { name: "web logs" });
  await link.focus();
  await page.evaluate(() =>
    (window as unknown as Fixture).kindTable.sort("deploys", { key: "service", direction: "descending" }),
  );
  await expect(heading(page, "Service")).toHaveAttribute("aria-sort", "descending");
  expect(await services(page)).toEqual(["worker", "web", "billing", "api"]);
  await expect(link).toBeFocused();
});

test("a large table windows rows without limiting the accessible count, sort or copy", async ({
  page,
  context,
  browserName,
}) => {
  await allowClipboard(context, browserName);
  await load(page, "stream-1000", "stream");
  const stream = table(page, "stream");
  const accessibleTable = stream.getByRole("table");
  await expect(accessibleTable).toHaveAttribute("aria-rowcount", "1001");
  await expect(stream.getByRole("row", { name: /run-1 unit/ })).toHaveAttribute("aria-rowindex", "2");
  expect(await stream.locator("tbody tr").count()).toBeLessThan(100);
  await expect(stream.getByRole("rowheader", { name: "run-1000", exact: true })).toHaveCount(0);
  const viewport = stream.locator('[data-slot="scroll-area-viewport"]');
  await sort(page, "Run", "stream").focus();
  await page.keyboard.press("PageDown");
  await expect.poll(() => viewport.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await viewport.evaluate((viewport) => {
    viewport.scrollTop = viewport.scrollHeight;
  });
  await expect(stream.getByRole("row", { name: /run-1000 / })).toHaveAttribute("aria-rowindex", "1001");
  expect(await stream.locator("tbody tr").count()).toBeLessThan(100);
  await sort(page, "Run", "stream").click();
  await sort(page, "Run", "stream").click();
  await stream.getByRole("button", { name: "Copy table" }).click();
  await expect
    .poll(async () => {
      const lines = (await readClipboard(page, browserName))?.split("\n");
      return lines && [lines.length, lines[1]?.split("\t")[0], lines.at(-1)?.split("\t")[0]];
    })
    .toEqual([1001, "run-1000", "run-1"]);
});

test("a row whose value changes keeps focus on its link", async ({ page }) => {
  await load(page);
  const link = table(page).getByRole("link", { name: "web logs" });
  await link.focus();
  await page.evaluate(() => (window as unknown as Fixture).kindTable.edit("deploys", 1));
  await expect(table(page).getByRole("row").nth(2).getByRole("cell").nth(1)).toHaveText("98,201");
  await expect(link).toBeFocused();
});

test("Copy writes the table as it shows, as tab-separated text", async ({ page, context, browserName }) => {
  await allowClipboard(context, browserName);
  await load(page);
  await sort(page, "Requests").click();
  await table(page).getByRole("button", { name: "Copy table" }).click();
  await expect
    .poll(() => readClipboard(page, browserName))
    .toBe(
      [
        "Service\tRegion\tRequests\tCost\tDeployed\tLogs",
        "worker\tus-east-1\t4,410\t\tNov 27, 2026\tjavascript:alert(1)",
        "web\teu-west-1\t98,200\t$38.20\tDec 2, 2026\tweb logs",
        "billing\tap-south-1\t311,000\t$96.00\tDec 19, 2026, 10:05 PM\thttps://logs.example.com/billing",
        "api\tus-east-1\t1,284,000\t$412.50\tDec 18, 2026, 9:41 AM\thttps://logs.example.com/api",
      ].join("\n"),
    );
});

test("agents sort, clear the sort and copy", async ({ page, context, browserName }) => {
  await allowClipboard(context, browserName);
  await load(page);
  await expectAgentActions(page, "Deployments", ["copy", "sortBy"]);
  const act = (action: string, args?: unknown[]) =>
    page.evaluate(
      ([name, values]) =>
        (window as unknown as Fixture).agent.act({
          steps: [
            { ref: "Deployments", action: name as string, ...(values ? { args: values as unknown[] } : {}) },
          ],
        }),
      [action, args] as const,
    );
  await act("sortBy", ["cost", "descending"]);
  await expect(heading(page, "Cost")).toHaveAttribute("aria-sort", "descending");
  expect((await sorts(page)).at(-1)).toEqual(["cost descending", "imperative"]);
  await expectAgentActions(page, "Deployments", ["clearSort", "copy", "sortBy"]);
  await act("clearSort");
  await expect(heading(page, "Cost")).not.toHaveAttribute("aria-sort");
  await act("copy");
  await expect.poll(() => readClipboard(page, browserName)).toContain("Service\tRegion");
});

test("1,000 rows stream in, and the headings stay where they were", async ({ page }) => {
  await load(page, "stream-10", "stream");
  const stream = table(page, "stream");
  const before = await stream
    .getByRole("columnheader")
    .evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().width));
  await page.evaluate(() => {
    const { kindTable } = window as unknown as { kindTable: { append(id: string): void } };
    for (let i = 0; i < 990; i++) kindTable.append("stream");
  });
  await expect(stream.getByRole("table")).toHaveAttribute("aria-rowcount", "1001");
  const after = await stream
    .getByRole("columnheader")
    .evaluateAll((cells) => cells.map((cell) => cell.getBoundingClientRect().width));
  expect(after).toEqual(before);
});

test("the sort buttons mirror their arrows right to left", async ({ page }) => {
  await page.goto("/?c=status&case=all");
  await addTestingKit(page);
  const problems = await page.evaluate(async () => {
    const kit = (
      window as unknown as {
        kindTesting: {
          checkDirection: (primitive: unknown, options: unknown, markup: string) => Promise<void>;
          dataTablePrimitive: unknown;
        };
      }
    ).kindTesting;
    const keys = ["a", "b", "c"];
    try {
      await kit.checkDirection(
        kit.dataTablePrimitive,
        { columns: keys.map((key) => ({ key, label: key.toUpperCase() })), rows: [] },
        `<root><table>${keys.map((key) => `<column value="${key}"><sort value="${key}">${key}</sort></column>`).join("")}</table></root>`,
      );
      return "";
    } catch (error) {
      return (error as Error).message;
    }
  });
  expect(problems).toBe("");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe reports no violations in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await load(page);
    // The fixture page has no background of its own, which axe reads as white.
    await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
    await sort(page, "Cost").click();
    const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
    expect(violations).toEqual([]);
  });
}
