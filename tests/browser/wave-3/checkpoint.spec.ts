import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";
import { layerOf } from "../layer.js";

type Fixture = {
  kindHost: {
    restores: { source: string; scope: string; resolve(): void; reject(): void }[];
    compares: string[];
    permit: boolean;
  };
  kindCheckpoint: { restore(restored: boolean): void };
  kindFollow: {
    get(): { following: boolean };
    update(count: number, change: "reset"): void;
  };
  kindAnnounced: string[];
  agent: { act(input: unknown): Promise<unknown> };
};

const checkpoint = (page: Page) => page.locator("#checkpoint");
const trigger = (page: Page) => checkpoint(page).getByRole("button", { name: "Restore checkpoint" });
// Firefox crashes running axe after a role query on these triggers (web decisions.md), so axe tests use this.
const triggerButton = (page: Page) => checkpoint(page).locator("[data-checkpoint-trigger]");
const dialog = (page: Page) => page.getByRole("alertdialog", { name: "Restore to this point?" });
const confirm = (page: Page) => dialog(page).getByRole("button", { name: "Restore" });
const cancel = (page: Page) => dialog(page).getByRole("button", { name: "Cancel" });
const part = (page: Page, name: string) =>
  checkpoint(page).locator(`[data-slot="kind-checkpoint-${name}"]:not([hidden])`);
const restores = (page: Page) =>
  page.evaluate(() => (window as unknown as Fixture).kindHost.restores.map(({ source }) => source));
const settle = (page: Page, index: number, outcome: "resolve" | "reject") =>
  page.evaluate(([i, o]) => (window as unknown as Fixture).kindHost.restores[i]?.[o](), [
    index,
    outcome,
  ] as const);
const announced = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindAnnounced);
const act = (page: Page, action: string, args: unknown[] = []) =>
  page.evaluate(
    ([a, rest]) =>
      (window as unknown as Fixture).agent
        .act({ steps: [{ ref: "Checkpoint", action: a, args: rest }] })
        .then(JSON.stringify, (error: Error) => error.message),
    [action, args] as const,
  );
const settled = (page: Page) =>
  page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState !== "running"),
  );

const open = async (page: Page, name = "all") => {
  // Records each text UI SDK's live regions are given.
  await page.addInitScript(() => {
    const texts: string[] = [];
    Object.assign(window, { kindAnnounced: texts });
    new MutationObserver((mutations) => {
      for (const { target } of mutations) {
        if (target instanceof Element && target.hasAttribute("aria-live") && target.textContent)
          texts.push(target.textContent);
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(`/?c=checkpoint&case=${name}`);
  await expect(triggerButton(page)).toBeVisible();
};

test("a group named Checkpoint, showing only its description and Restore", async ({ page }) => {
  await open(page);
  const group = page.getByRole("group", { name: "Checkpoint" });
  await expect(group).toBeVisible();
  await expect(group).toHaveAccessibleDescription("Before editing auth.ts");
  await expect(group).toHaveAttribute("data-agent-confirm", /.+/);
  await expect(part(page, "line")).toHaveAttribute("aria-hidden", "true");
  // No label shows unless the host passes one: the row starts with its description.
  await expect(part(page, "label")).toHaveCount(0);
  const [row, description] = await Promise.all([
    group.boundingBox(),
    part(page, "description").boundingBox(),
  ]);
  expect(description?.x).toBe(row?.x);
});

test("Restore asks first, starting on Cancel, and Escape and Cancel close without restoring", async ({
  page,
}) => {
  await open(page);
  await trigger(page).click();
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page)).toHaveAccessibleDescription("Changes after it will be discarded.");
  await expect(cancel(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expect(trigger(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(cancel(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog(page)).toBeHidden();
  await expect(trigger(page)).toBeFocused();
  expect(await restores(page)).toEqual([]);
});

test("a custom restore passes the choice ID and stays busy until the host finishes", async ({ page }) => {
  await open(page, "choices");
  await trigger(page).click();
  await expect(dialog(page).getByRole("radio", { name: "Save point" })).toBeChecked();
  await dialog(page)
    .getByRole("radio", { name: /Local history/ })
    .click();
  await confirm(page).click();
  await expect(page.locator("[data-choice]")).toHaveText("local");
  await expect(dialog(page)).toHaveAttribute("aria-busy", "true");
  await expect(confirm(page)).toBeDisabled();
  await dialog(page).getByRole("radio", { name: "Save point" }).click();
  await expect(dialog(page).getByRole("radio", { name: /Local history/ })).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeVisible();
  await page.locator("[data-finish]").evaluate((button: HTMLButtonElement) => button.click());
  await expect(dialog(page)).toBeHidden();
  await expect(checkpoint(page)).toContainText("Restored");
});

test("an authored Web radio group confirms the choice it shows", async ({ page }, testInfo) => {
  test.skip(layerOf(testInfo) !== "web");
  await open(page, "choices");
  await page.locator("kind-checkpoint-scope").evaluate((scope) => {
    scope.innerHTML = `<ui-radio-group default-value="local">
      <ui-radio value="snapshot">Save point</ui-radio>
      <ui-radio value="local">Local history</ui-radio>
    </ui-radio-group>`;
  });
  await trigger(page).click();
  const checked = dialog(page).locator('[role="radio"][aria-checked="true"]');
  await expect(checked).toHaveCount(1);
  const value = await checked.getAttribute("value");
  await confirm(page).click();
  await expect(page.locator("[data-choice]")).toHaveText(value ?? "");
});

test("replacement choices select a visible retry target after restoring", async ({ page }, testInfo) => {
  test.skip(layerOf(testInfo) !== "solid");
  await open(page, "choices");
  await trigger(page).click();
  await dialog(page)
    .getByRole("radio", { name: /Local history/ })
    .click();
  await confirm(page).click();
  await expect(page.locator("[data-choice]")).toHaveText("local");
  await page.locator("[data-retry]").evaluate((button: HTMLButtonElement) => button.click());
  await expect(dialog(page).getByRole("radio", { name: "Latest revision" })).toBeChecked();
  await confirm(page).click();
  await expect(page.locator("[data-choice]")).toHaveText("latest");
});

test("only a successful conversation restore pins an external scroller", async ({ page }, testInfo) => {
  test.skip(layerOf(testInfo) !== "react", "The external follow controller fixture is in React.");
  await open(page, "outside-conversation");
  const following = () => page.evaluate(() => (window as unknown as Fixture).kindFollow.get().following);
  const distance = () =>
    page.locator("[data-host-scroller]").evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop);
  await expect.poll(distance).toBeGreaterThan(24);
  await trigger(page).click();
  await dialog(page).getByRole("radio", { name: "Code only" }).click();
  await confirm(page).click();
  await settle(page, 0, "resolve");
  await expect(dialog(page)).toBeHidden();
  expect(await following()).toBe(false);
  expect(await distance()).toBeGreaterThan(24);

  await trigger(page).click();
  await dialog(page).getByRole("radio", { name: "Conversation only" }).click();
  await confirm(page).click();
  await settle(page, 1, "reject");
  await expect(dialog(page).getByText("Couldn't restore. Try again.")).toBeVisible();
  expect(await following()).toBe(false);
  expect(await distance()).toBeGreaterThan(24);
  await confirm(page).click();
  await page.evaluate(() => (window as unknown as Fixture).kindFollow.update(20, "reset"));
  await settle(page, 2, "resolve");
  await expect(dialog(page)).toBeHidden();
  expect(await following()).toBe(false);
  expect(await distance()).toBeGreaterThan(24);

  await trigger(page).click();
  await dialog(page).getByRole("radio", { name: "Conversation only" }).click();
  await confirm(page).click();
  await settle(page, 3, "resolve");
  await expect.poll(following).toBe(true);
  await expect.poll(distance).toBeLessThanOrEqual(1);
});

test("a restore that rejects keeps the dialog open with the error, then works again", async ({ page }) => {
  await open(page);
  await trigger(page).click();
  await confirm(page).click();
  await expect(confirm(page)).toHaveAttribute("aria-disabled", "true");
  await expect(cancel(page)).toHaveAttribute("aria-disabled", "true");
  // A pending Restore holds its running mark, and the dialog says it's busy.
  await expect(confirm(page).locator("[data-kind-pending-mark]")).toBeVisible();
  await expect(dialog(page)).toHaveAttribute("aria-busy", "true");
  await page.keyboard.press("Escape");
  await cancel(page).evaluate((button) => (button as HTMLElement).click());
  await expect(dialog(page)).toBeVisible();
  await settle(page, 0, "reject");
  await expect(dialog(page).getByText("Couldn't restore. Try again.")).toBeVisible();
  await expect(confirm(page).locator("[data-kind-pending-mark]")).toBeHidden();
  await expect(dialog(page)).not.toHaveAttribute("aria-busy");
  await expect(confirm(page)).not.toHaveAttribute("aria-disabled");
  await expect.poll(() => announced(page)).toContain("Checkpoint not restored");
  await confirm(page).click();
  await expect(dialog(page).getByText("Couldn't restore. Try again.")).toBeHidden();
  await settle(page, 1, "resolve");
  await expect(dialog(page)).toBeHidden();
  await expect(trigger(page)).toBeFocused();
  expect(await restores(page)).toEqual(["mouse", "mouse"]);
});

test("a double press on the dialog's Restore calls the host once", async ({ page }) => {
  await open(page);
  await trigger(page).click();
  await confirm(page).evaluate((button: HTMLElement) => {
    button.click();
    button.click();
  });
  expect(await restores(page)).toHaveLength(1);
});

test("restored swaps Restore for Restored in place, and focus follows", async ({ page }) => {
  await open(page);
  const boxes = () =>
    page.evaluate(() =>
      ["above", "checkpoint", "below"].map((id) =>
        document.getElementById(id)?.getBoundingClientRect().toJSON(),
      ),
    );
  const before = await boxes();
  await trigger(page).click();
  await confirm(page).click();
  await settle(page, 0, "resolve");
  await expect(trigger(page)).toBeFocused();
  await page.evaluate(() => (window as unknown as Fixture).kindCheckpoint.restore(true));
  await expect(part(page, "restored")).toHaveText("Restored");
  await expect(part(page, "restored")).toBeFocused();
  await expect(trigger(page)).toHaveCount(0);
  expect(await boxes()).toEqual(before);
  await expect.poll(() => announced(page)).toContain("Checkpoint restored");
});

test("restored while the dialog is open closes it and frees the page", async ({ page }) => {
  await open(page);
  await trigger(page).click();
  await confirm(page).click();
  await page.evaluate(() => (window as unknown as Fixture).kindCheckpoint.restore(true));
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator("[inert]")).toHaveCount(0);
  await expect(part(page, "restored")).toBeVisible();
  await settle(page, 0, "resolve");
  await page.evaluate(() => (window as unknown as Fixture).kindCheckpoint.restore(false));
  await expect(trigger(page)).toBeVisible();
  await expect(dialog(page)).toBeHidden();
});

test("an agent pressing the dialog's Restore needs a person", async ({ page }) => {
  await open(page);
  await trigger(page).click();
  await expect(confirm(page)).toHaveAttribute("data-agent-confirm", /.+/);
});

test("an agent's restore needs a person, then opens the dialog and restores nothing (D7)", async ({
  page,
}) => {
  // The agent names a checkpoint by its root, which `@ui-sdk/svelte` keys once the host gives it an id.
  await open(page);
  // The bridge adds its generic `press` to any component holding a button.
  await expectAgentActions(page, "Checkpoint", ["restore", "press"]);
  expect(await act(page, "restore")).toContain("The person said no");
  await expect(dialog(page)).toBeHidden();
  await page.evaluate(() => {
    (window as unknown as Fixture).kindHost.permit = true;
  });
  expect(await act(page, "restore")).toContain('"ok":true');
  await expect(dialog(page)).toBeVisible();
  await expect(cancel(page)).toBeFocused();
  expect(await restores(page)).toEqual([]);
  await expectAgentActions(page, "Checkpoint", ["press"]);
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toBeHidden();
  await expectAgentActions(page, "Checkpoint", ["restore", "press"]);
});

test("the scope chooses what to restore, and the loss sentence and note follow it", async ({ page }) => {
  await open(page, "scoped");
  await trigger(page).click();
  const scopes = dialog(page).getByRole("radiogroup", { name: "Restore" });
  await expect(dialog(page)).toHaveAccessibleDescription(
    "Undoes changes to 3 files (+12 \u221240) and removes 4 later messages. Code from 2 messages can't be restored.",
  );
  await expect(
    dialog(page).getByText("Before \u201cSwitch to the session table\u201d, 4 min ago."),
  ).toBeVisible();
  await expect(scopes.getByRole("radio", { name: "Code and conversation" })).toBeChecked();
  await scopes.getByRole("radio", { name: "Code and conversation" }).focus();
  await page.keyboard.press("ArrowDown");
  await expect(scopes.getByRole("radio", { name: "Code only" })).toBeChecked();
  await expect(dialog(page)).toHaveAccessibleDescription(
    "Undoes changes to 3 files (+12 \u221240). The conversation stays. Code from 2 messages can't be restored.",
  );
  await scopes.getByText("Conversation only").click();
  await expect(dialog(page)).toHaveAccessibleDescription("Removes 4 later messages. The code stays.");
  await confirm(page).click();
  expect(await page.evaluate(() => (window as unknown as Fixture).kindHost.restores[0]?.scope)).toBe(
    "conversation",
  );
  await settle(page, 0, "resolve");
  await page.evaluate(() => (window as unknown as Fixture).kindCheckpoint.restore(true));
  await expect(part(page, "restored")).toHaveText("Restored conversation4 messages");
  await expect(part(page, "restored").locator("[data-checkpoint-outcome-meta]")).toHaveText("4 messages");
});

test("Compare calls the host and keeps the dialog open", async ({ page }) => {
  await open(page, "scoped");
  await trigger(page).click();
  await dialog(page).getByRole("button", { name: "Compare" }).click();
  await expect(dialog(page)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as Fixture).kindHost.compares)).toEqual(["mouse"]);
});

test("an open dialog offers the agent setScope and compare, and refuses an unknown scope", async ({
  page,
}) => {
  // The agent names a checkpoint by its root, which `@ui-sdk/svelte` keys once the host gives it an id.
  await open(page, "scoped");
  await trigger(page).click();
  await expectAgentActions(page, "Checkpoint", ["setScope", "compare", "press"]);
  await page.evaluate(() => {
    (window as unknown as Fixture).kindHost.permit = true;
  });
  expect(await act(page, "setScope", ["everything"])).not.toContain('"ok":true');
  expect(await act(page, "setScope", ["code"])).toContain('"ok":true');
  await expect(dialog(page).getByRole("radio", { name: "Code only" })).toBeChecked();
  expect(await act(page, "compare")).toContain('"ok":true');
  expect(await page.evaluate(() => (window as unknown as Fixture).kindHost.compares)).toEqual(["agent"]);
});

test("narrow, the dialog docks to the bottom as a sheet", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "scoped");
  await trigger(page).click();
  const content = page.locator('[data-slot="alert-dialog-content"]');
  await expect(content).toBeVisible();
  await settled(page);
  const box = await content.boundingBox();
  expect(box && Math.round(box.y + box.height)).toBe(844);
  expect(box?.width).toBe(390);
});

for (const [name, fixture, reducedMotion] of [
  ["the motion option", "reduced", null],
  ["prefers-reduced-motion", "all", "reduce"],
] as const) {
  test(`with reduced motion through ${name} the dialog only fades`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await open(page, fixture);
    await trigger(page).click();
    const content = page.locator('[data-slot="alert-dialog-content"]');
    await expect(content).toBeVisible();
    const transition = await content.evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        property: style.transitionProperty,
        duration: style.transitionDuration,
        translate: style.translate,
      };
    });
    expect(transition).toEqual({ property: "opacity", duration: "0.12s", translate: "none" });
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe reports no violations with the dialog open in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await open(page, "scoped");
    // The fixture page has no background of its own, which axe reads as white.
    await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
    const before = await new AxeBuilder({ page }).include("#root").analyze();
    expect(before.violations).toEqual([]);
    await triggerButton(page).click();
    await expect(page.locator('[data-slot="alert-dialog-content"]')).toBeVisible();
    await settled(page);
    const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
    expect(violations).toEqual([]);
  });
}
