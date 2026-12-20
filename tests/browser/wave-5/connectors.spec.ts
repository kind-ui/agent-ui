import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";

type Change = { connector: string; tools: string[]; enabled: boolean; reason: string; source?: string };
type Fixture = {
  kindHost: { changes: Change[]; signIns: { connector: string; source: string }[] };
  agent: { act(input: unknown): Promise<unknown> };
};

const trigger = (page: Page) => page.getByRole("button", { name: /^Connectors, / });
const row = (page: Page, name: RegExp) => page.getByRole("menuitem", { name });
const toggle = (page: Page, name: string) => page.getByRole("menuitemcheckbox", { name });
const changes = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindHost.changes);
// The "Connecting" row's spinner loops, so only animations that end count.
const settled = (page: Page) =>
  page.waitForFunction(
    () =>
      !document.querySelector("[data-starting-style]") &&
      document
        .getAnimations()
        .every(
          (animation) =>
            !(animation.timeline instanceof DocumentTimeline) ||
            animation.effect?.getTiming().iterations === Number.POSITIVE_INFINITY ||
            animation.playState !== "running",
        ),
  );

const load = async (page: Page, name = "all") => {
  await page.goto(`/?c=connectors&case=${name}`);
  await expect(trigger(page)).toBeVisible();
};

test("the trigger says how many tools are on, and each server its status", async ({ page }) => {
  await load(page);
  await expect(trigger(page)).toHaveAccessibleName("Connectors, 4 tools on");
  await expect(trigger(page)).toHaveText("4");
  await trigger(page).click();
  await expect(row(page, /^GitHub/)).toHaveAccessibleName("GitHub 2 of 3 tools on");
  await expect(row(page, /^GitHub/)).toHaveAttribute("aria-haspopup", "menu");
  await expect(row(page, /^Google Drive/)).toHaveAccessibleName("Google Drive Sign in");
  await expect(row(page, /^Google Drive/)).not.toHaveAttribute("aria-disabled");
  await expect(row(page, /^Sentry/)).toHaveAttribute("aria-disabled", "true");
  await expect(row(page, /^Postgres/)).toHaveAccessibleName("Postgres Connection refused Failed");
  await expect(row(page, /^Postgres/)).toHaveAttribute("aria-disabled", "true");
});

test("a tool's switch and All tools report the change, the menu stays open and the count follows", async ({
  page,
}) => {
  await load(page);
  await trigger(page).focus();
  await page.keyboard.press("Enter");
  await expect(row(page, /^GitHub/)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  const all = toggle(page, "All tools");
  await expect(all).toBeFocused();
  await expect(all).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  const merge = toggle(page, "Merge pull request");
  await expect(merge).toBeFocused();
  await page.keyboard.press("Space");
  await expect(merge).toHaveAttribute("aria-checked", "true");
  await expect(all).toHaveAttribute("aria-checked", "true");
  await expect(merge).toBeFocused();
  await all.click();
  await expect(toggle(page, "Search issues")).toHaveAttribute("aria-checked", "false");
  await expect(trigger(page)).toHaveAccessibleName("Connectors, 2 tools on");
  expect(await changes(page)).toEqual([
    { connector: "github", tools: ["merge_pr"], enabled: true, reason: "item-press", source: "keyboard" },
    {
      connector: "github",
      tools: ["search_issues", "create_pr", "merge_pr"],
      enabled: false,
      reason: "item-press",
      source: "mouse",
    },
  ]);
});

test("a change the host cancels leaves the switch as it was", async ({ page }) => {
  await load(page, "refusing");
  await trigger(page).click();
  await row(page, /^GitHub/).press("ArrowRight");
  await toggle(page, "Search issues").click();
  await expect(toggle(page, "Search issues")).toHaveAttribute("aria-checked", "true");
  expect((await changes(page)).map(({ tools, enabled }) => [tools, enabled])).toEqual([
    [["search_issues"], false],
  ]);
});

test("Sign in calls the host with the server's id", async ({ page }) => {
  await load(page);
  await trigger(page).click();
  await row(page, /^Google Drive/).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as Fixture).kindHost.signIns))
    .toEqual([{ connector: "drive", source: "mouse" }]);
});

test("agent actions: setTool, setConnector and signIn, with unknown and disconnected servers refused", async ({
  page,
}) => {
  await load(page);
  // The bridge adds its generic `press` to a component with `open` state and no `setValue`, as for Add Menu.
  await expectAgentActions(page, "Connectors", ["open", "setTool", "setConnector", "signIn", "press"]);
  const act = (action: string, args: unknown[]) =>
    page.evaluate(
      ([action, args]) =>
        (window as unknown as Fixture).agent.act({ steps: [{ ref: "Connectors", action, args }] }),
      [action, args] as const,
    );
  expect(JSON.stringify(await act("setTool", ["github", "merge_pr", true]))).not.toContain("error");
  expect(JSON.stringify(await act("setConnector", ["linear", false]))).not.toContain("error");
  expect(JSON.stringify(await act("signIn", ["drive"]))).not.toContain("error");
  expect(JSON.stringify(await act("setTool", ["sentry", "x", true]))).toContain("error");
  expect(JSON.stringify(await act("setTool", ["nope", "x", true]))).toContain("error");
  expect(await changes(page)).toEqual([
    { connector: "github", tools: ["merge_pr"], enabled: true, reason: "imperative", source: "agent" },
    {
      connector: "linear",
      tools: ["list_issues", "update_issue"],
      enabled: false,
      reason: "imperative",
      source: "agent",
    },
  ]);
  await expect(trigger(page)).toHaveAccessibleName("Connectors, 3 tools on");
});

for (const scheme of ["light", "dark"] as const)
  test(`axe passes with the menu and a submenu open, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await load(page);
    await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
    await trigger(page).click();
    await row(page, /^GitHub/).press("ArrowRight");
    await expect(toggle(page, "All tools")).toBeFocused();
    await settled(page);
    const results = await new AxeBuilder({ page }).include("#root").analyze();
    expect(results.violations).toEqual([]);
  });
