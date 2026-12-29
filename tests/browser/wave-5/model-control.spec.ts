import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";
import { layerOf } from "../layer.js";

type Change = { component: string; value: unknown; reason: string; source?: string };
type Fixture = {
  kindHost: { changes: Change[] };
  agent: { act(input: unknown): Promise<unknown> };
};

const NAME = "Model, Claude Opus 5.5, Medium effort";
const trigger = (page: Page) => page.locator('#control [data-slot="menu-trigger"]').first();
const option = (page: Page, name: RegExp) => page.getByRole("menuitemradio", { name });
const changes = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindHost.changes);
const act = (page: Page, ref: string, action: string, args: unknown[] = []) =>
  page.evaluate(
    ({ ref, action, args }) =>
      (window as unknown as Fixture).agent
        .act({ steps: [{ ref, action, args }] })
        .then(JSON.stringify, (error: Error) => error.message),
    { ref, action, args },
  );
// A sheet's drag runs on scroll-driven animations, which never finish, so only time-driven ones count.
const settled = (page: Page) =>
  page.waitForFunction(
    () =>
      !document.querySelector("[data-starting-style]") &&
      document
        .getAnimations()
        .every(
          (animation) =>
            !(animation.timeline instanceof DocumentTimeline) || animation.playState !== "running",
        ),
  );

const load = async (page: Page, name = "all") => {
  await page.goto(`/?c=model-control&case=${name}`);
  await expect(trigger(page)).toHaveAccessibleName(NAME);
};

const row = (page: Page, name: RegExp) => page.getByRole("menuitem", { name });
const openRow = async (page: Page, name: RegExp) => {
  await row(page, name).focus();
  await page.keyboard.press("Enter");
};

test("host can open Effort directly and focus the current level", async ({ page }) => {
  await load(page, "controlled");
  await expect(trigger(page)).toHaveAttribute("id", "model-button");
  await expect(trigger(page)).toHaveAttribute("data-host-trigger", "model");
  await expect(trigger(page).locator("kbd")).not.toBeEmpty();
  await page.getByRole("button", { name: "Open effort" }).click();
  await expect(page.getByRole("menu", { name: NAME, exact: true })).toBeVisible();
  await expect(option(page, /^Medium$/)).toBeFocused();
  await expect(option(page, /^Medium$/)).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(row(page, /^Effort/)).toBeFocused();
  await expect(row(page, /^Effort/).locator("kbd")).not.toBeEmpty();
  await openRow(page, /^Context window/);
  await expect(option(page, /^1M$/)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(row(page, /^Context window/)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
});

test("keyboard opening takes focus to the initial submenu", async ({ page }, testInfo) => {
  test.skip(layerOf(testInfo) !== "vue");
  await load(page, "default-row");
  await trigger(page).focus();
  await page.keyboard.press("Enter");
  await expect(option(page, /^Medium$/)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Escape");
  await trigger(page).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitemcheckbox", { name: "Fast mode" })).toBeFocused();
});

test("Vue v-model:multiple updates the selected target without a change listener", async ({
  page,
}, testInfo) => {
  test.skip(layerOf(testInfo) !== "vue");
  await page.goto("/?c=model-control&case=multiple");
  await trigger(page).click();
  await openRow(page, /^Effort: Claude Opus/);
  await option(page, /^High$/).click();
  await expect(page.locator("[data-target-effort]")).toHaveText("high");
  await expect(option(page, /^High$/)).toHaveAttribute("aria-checked", "true");
});

test.describe("touch sheet", () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true });

  test("the host can focus Effort directly in a Web sheet", async ({ page }, testInfo) => {
    test.skip(layerOf(testInfo) !== "web");
    await load(page, "controlled");
    await page.getByRole("button", { name: "Open effort" }).tap();
    await expect(option(page, /^Medium$/)).toBeFocused();
  });
});

test("the trigger shows only the current effort in muted text beside the model", async ({ page }) => {
  await load(page);
  const button = trigger(page);
  const level = button.locator("[data-model-control-effort]");
  await expect(level).toHaveText("Medium");
  const before = await button.evaluate((el) => el.getBoundingClientRect().width);
  await act(page, NAME, "setEffort", ["low"]);
  await expect(button).toHaveAccessibleName("Model, Claude Opus 5.5, Low effort");
  await expect(level).toHaveText("Low");
  await expect(button).not.toContainText("·");
  const gap = await level.evaluate((el) => {
    const rtl = getComputedStyle(el).direction === "rtl";
    const label = el.getBoundingClientRect();
    if (!el.previousElementSibling) throw new Error("Missing trigger model name");
    const model = el.previousElementSibling.getBoundingClientRect();
    return rtl ? model.left - label.right : label.left - model.right;
  });
  expect(gap).toBeGreaterThan(0);
  expect(gap).toBeLessThan(9);
  expect(await button.evaluate((el) => el.getBoundingClientRect().width)).toBeLessThan(before);
  await expect(level).not.toHaveCSS(
    "color",
    await button.locator("[data-model-control-model]").evaluate((el) => getComputedStyle(el).color),
  );
});

test("the trigger reads the model and effort; the menu holds the toggle, then Model, Effort and Context window", async ({
  page,
}) => {
  await load(page);
  await expect(trigger(page).locator("[data-model-control-effort]")).toHaveText("Medium");
  await expect(page.getByRole("group", { name: NAME })).toBeVisible();
  await trigger(page).click();
  const menu = page.getByRole("menu").first();
  await expect(menu.getByRole("menuitemcheckbox", { name: "Fast mode" })).toBeVisible();
  await expect(menu.getByRole("menuitem")).toHaveText([
    /^Model.*Claude Opus 5\.5/,
    /^Effort.*Medium/,
    /^Context window.*1M/,
  ]);
  // Each row stays on one line, its value at the end.
  for (const name of [/^Model/, /^Effort/, /^Context window/]) {
    const box = await row(page, name).boundingBox();
    expect(box?.height).toBeLessThan(40);
  }
});

test("the Model submenu lists every model with its icon, more behind More models; a choice falls back to an effort it supports", async ({
  page,
}) => {
  await load(page);
  await expect(trigger(page).locator("[data-slot=menu-item-icon] svg")).toHaveCount(1);
  await trigger(page).click();
  await openRow(page, /^Model/);
  await expect(option(page, /Claude Opus 5\.5/)).toHaveAttribute("aria-checked", "true");
  await expect(option(page, /Claude Opus 5\.5/)).toBeFocused();
  await expect(page.getByText("Anthropic", { exact: true })).toHaveCount(0);
  await expect(option(page, /Claude Opus 5\.5/).locator("svg path")).toHaveAttribute("fill", "#d97757");
  await expect(option(page, /GPT-6\.1 Terra/).locator("img")).toHaveCount(1);
  await expect(option(page, /GPT-5\.6 Sol/)).toBeHidden();
  await option(page, /GPT-6\.1 Terra/).click();
  await expect(trigger(page)).toHaveAccessibleName("Model, GPT-6.1 Terra, Medium effort");
  await expect(trigger(page).locator("img")).toHaveCount(1);
  await openRow(page, /^More models/);
  // Each copy of a mark with gradients, filters and masks names its own, so none paints with another's.
  const gemini = option(page, /Gemini 4 Argon/).locator("svg");
  await expect(gemini.locator("mask")).toHaveCount(1);
  const ids = await page
    .locator("[data-slot=menu-item-icon] [id]")
    .evaluateAll((els) => els.map((el) => el.id));
  expect(new Set(ids).size).toBe(ids.length);
  expect(await gemini.locator("g").first().getAttribute("mask")).toBe(
    `url(#${await gemini.locator("mask").getAttribute("id")})`,
  );
  await option(page, /GPT-5\.6 Sol/).click();
  await expect(trigger(page)).toHaveAccessibleName("Model, GPT-5.6 Sol, Medium effort");
  await expect(option(page, /GPT-5\.6 Sol/)).toHaveAttribute("aria-checked", "true");
  await expect(option(page, /GPT-6\.1 Terra/)).toHaveAttribute("aria-checked", "false");
  expect((await changes(page)).map(({ component, value, reason }) => [component, value, reason])).toEqual([
    ["model", "terra", "item-press"],
    ["model", "sol", "item-press"],
  ]);
});

test("levels the model doesn't support are dimmed and can't be chosen", async ({ page }) => {
  await load(page);
  await act(page, NAME, "setModel", ["terra"]);
  await expect(trigger(page)).toHaveAccessibleName("Model, GPT-6.1 Terra, Medium effort");
  await trigger(page).focus();
  await page.keyboard.press("Enter");
  await openRow(page, /^Effort/);
  await expect(option(page, /^High/)).toHaveAttribute("aria-disabled", "true");
  // Playwright waits for an aria-disabled item to be enabled; a person can still press it.
  await option(page, /^High/).click({ force: true });
  await expect(trigger(page)).toHaveAccessibleName("Model, GPT-6.1 Terra, Medium effort");
  await option(page, /^Low/).focus();
  await page.keyboard.press("Enter");
  await expect(trigger(page)).toHaveAccessibleName("Model, GPT-6.1 Terra, Low effort");
  expect((await changes(page)).at(-1)).toMatchObject({
    component: "effort",
    value: "low",
    source: "keyboard",
  });
});

test("a model without effort levels dims them all; one with fewer context windows falls back to one it has", async ({
  page,
}) => {
  await load(page);
  await act(page, NAME, "setModel", ["haiku"]);
  await expect(trigger(page)).toHaveAccessibleName("Model, Claude Haiku 5.5");
  expect((await changes(page)).at(-1)).toMatchObject({
    component: "context-window",
    value: "200k",
    reason: "model-change",
  });
  await trigger(page).click();
  await expect(row(page, /^Context window/)).toHaveAccessibleName(/200K/);
  await openRow(page, /^Effort/);
  for (const level of [/^Low/, /^Max/])
    await expect(option(page, level)).toHaveAttribute("aria-disabled", "true");
});

test("choosing a context window reports it", async ({ page }) => {
  await load(page);
  await trigger(page).click();
  await openRow(page, /^Context window/);
  await option(page, /^200K/).click();
  await expect(row(page, /^Context window/)).toHaveAccessibleName(/200K/);
  expect((await changes(page)).at(-1)).toMatchObject({
    component: "context-window",
    value: "200k",
    reason: "item-press",
  });
});

test("agents choose a model, an effort and a context window, refusing one the model doesn't support", async ({
  page,
}) => {
  await load(page);
  await expectAgentActions(page, NAME, [
    "open",
    "toggle",
    "setValue",
    "setModel",
    "setEffort",
    "setContextWindow",
    "run",
  ]);
  await act(page, NAME, "setEffort", ["max"]);
  await expect(trigger(page)).toHaveAccessibleName("Model, Claude Opus 5.5, Max effort");
  await act(page, "Model, Claude Opus 5.5, Max effort", "setModel", ["terra"]);
  await expect(trigger(page)).toHaveAccessibleName("Model, GPT-6.1 Terra, Medium effort");
  await act(page, "Model, GPT-6.1 Terra, Medium effort", "setEffort", ["high"]);
  await expect(trigger(page)).toHaveAccessibleName("Model, GPT-6.1 Terra, Medium effort");
  await act(page, "Model, GPT-6.1 Terra, Medium effort", "setContextWindow", ["200k"]);
  expect(
    (await changes(page)).map(({ component, value, reason, source }) => [component, value, reason, source]),
  ).toEqual([
    ["effort", "max", "imperative", "agent"],
    ["model", "terra", "imperative", "agent"],
    ["effort", "medium", "model-change", "agent"],
    ["context-window", "200k", "imperative", "agent"],
  ]);
});

test("a refused model or effort keeps the old one", async ({ page }) => {
  await load(page, "refusing");
  await trigger(page).click();
  await openRow(page, /^Effort/);
  await option(page, /^High/).click();
  await expect(option(page, /^Medium/)).toHaveAttribute("aria-checked", "true");
  await expect(trigger(page)).toHaveAccessibleName(NAME);
  await page.keyboard.press("Escape");
  // Off the menu, so the pointer resting where High was doesn't open another row's submenu.
  await page.mouse.move(0, 0);
  await openRow(page, /^Model/);
  await option(page, /GPT-6\.1 Terra/).click();
  await expect(option(page, /Claude Opus 5\.5/)).toHaveAttribute("aria-checked", "true");
  await expect(trigger(page)).toHaveAccessibleName(NAME);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe reports no violations with the menu open in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await load(page);
    // The fixture page has no background of its own, which axe reads as white.
    await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
    await trigger(page).click();
    await openRow(page, /^Model/);
    await expect(option(page, /Claude Opus 5\.5/)).toBeVisible();
    await settled(page);
    const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
    expect(violations).toEqual([]);
  });
}

test.describe("in a short window", () => {
  test.use({ viewport: { width: 800, height: 280 } });

  test("the Model submenu stays inside the window, and the arrow keys reach its last row", async ({
    page,
  }) => {
    await load(page);
    await trigger(page).focus();
    await page.keyboard.press("Enter");
    await openRow(page, /^Model/);
    await expect(option(page, /Claude Opus 5\.5/)).toBeFocused();
    await settled(page);
    const content = page.getByRole("menu").nth(1);
    const box = await content.evaluate((el) => {
      const { top, bottom } = el.getBoundingClientRect();
      return { top, bottom };
    });
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(280);
    const last = content.getByRole("menuitem").last();
    await page.keyboard.press("ArrowUp");
    await expect(last).toBeFocused();
    expect(await last.evaluate((el) => el.getBoundingClientRect().bottom <= 280)).toBe(true);
  });
});

test("the main menu explains policy and cost, and a locked effort refuses people and agents", async ({
  page,
}) => {
  await page.goto("/?c=model-control&case=cost");
  const name = "Model, Claude Sonnet 5.5, From prompt effort";
  await expect(trigger(page)).toHaveAccessibleName(name);
  await expect(trigger(page).locator("[data-model-control-effort]")).toHaveText("From prompt");
  await trigger(page).click();
  await expect(page.locator("[data-menu-note]")).toHaveText([
    "Set by your organization",
    "Cost per request, relative to the default model.",
  ]);
  const effort = row(page, /^Effort.*Fixed for this turn.*Medium/);
  await expect(effort).toHaveAttribute("aria-disabled", "true");
  await effort.focus();
  await expect(effort).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(effort).toHaveAttribute("aria-expanded", "false");
  expect(await act(page, name, "setEffort", ["low"])).toContain("Fixed for this turn");
  await expect(trigger(page)).toHaveAccessibleName(name);
  const fast = page.getByRole("menuitemcheckbox", { name: /Fast mode.*Required by policy/ });
  await expect(fast).toHaveAttribute("aria-disabled", "true");
  await fast.focus();
  await expect(fast).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(fast).toHaveAttribute("aria-checked", "true");
  await openRow(page, /^Context window/);
  const unavailable = option(page, /1M.*Requires a higher tier/);
  await expect(unavailable).toHaveAttribute("aria-disabled", "true");
  await unavailable.focus();
  await expect(unavailable).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(unavailable).toHaveAttribute("aria-checked", "false");
  await page.keyboard.press("ArrowLeft");
  await openRow(page, /^Model/);
  const opus = page.getByRole("menuitemradio", { name: /^Claude Opus 5\.5/ });
  await expect(opus).toHaveAccessibleName(/^Claude Opus 5\.5 ?, 3 times the cost$/);
  await expect(opus.locator("[data-menu-meta]")).toHaveText("3×");
});
