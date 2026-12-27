import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";
import { layerOf } from "../layer.js";

type Fixture = {
  kindSpeech: { calls: string[]; finish(): void; fail(): void };
  kindAnnounced: string[];
};

const recordAnnouncements = (page: Page) =>
  page.addInitScript(() => {
    const texts: string[] = [];
    Object.assign(window, { kindAnnounced: texts });
    new MutationObserver((mutations) => {
      for (const { target } of mutations) {
        if (target instanceof Element && target.hasAttribute("aria-live") && target.textContent)
          texts.push(target.textContent);
      }
    }).observe(document, { childList: true, subtree: true });
  });

const speech = (page: Page, call?: "finish" | "fail") =>
  page.evaluate((name) => {
    const { kindSpeech } = window as unknown as Fixture;
    if (name) kindSpeech[name]();
    return [...kindSpeech.calls];
  }, call);

test.describe("Kbd", () => {
  test("writes keys as this platform does, and keeps written ones", async ({ page }) => {
    await page.goto("/?c=kbd&case=all");
    // A web `kind-kbd` holds the `kbd`, which React's `Kbd` is.
    const search = page.locator("[data-kind-kbd]#search, #search > [data-kind-kbd]");
    await expect(search).toHaveText(/⌘K|Ctrl\+K/);
    await expect(search).toHaveAttribute("translate", "no");
    await expect(page.locator("#help")).toHaveText(/\?/);
    await expect(page.locator("#written")).toHaveText("Esc");
  });
});

test.describe("Shortcuts Sheet", () => {
  const trigger = (page: Page) => page.getByRole("button", { name: "Keyboard shortcuts", exact: true });
  const sheet = (page: Page) => page.getByRole("dialog", { name: "Keyboard shortcuts" });

  test("? opens it, listing registered shortcuts and items by group", async ({ page }) => {
    await page.goto("/?c=shortcuts-sheet&case=all");
    await expect(trigger(page)).toHaveAttribute("aria-keyshortcuts", "?");
    await page.keyboard.press("?");
    await expect(sheet(page)).toBeVisible();
    const groups = sheet(page).locator("[data-shortcuts-sheet-group]");
    await expect(groups.locator("[data-shortcuts-sheet-group-label]")).toHaveText([
      "General",
      "Chats",
      "Composer",
    ]);
    await expect(groups.nth(0)).toContainText("Keyboard shortcuts");
    await expect(groups.nth(1)).toContainText("New chat");
    await expect(groups.nth(2).locator("li")).toHaveCount(2);
    await expect(groups.nth(2).locator("kbd").first()).toHaveText(/↩|Enter/);
    const axe = await new AxeBuilder({ page }).include("[role=dialog]").analyze();
    expect(axe.violations).toEqual([]);
  });

  test("Done and Escape close it and return focus to the trigger", async ({ page }) => {
    await page.goto("/?c=shortcuts-sheet&case=all");
    await trigger(page).click();
    await sheet(page).getByRole("button", { name: "Done" }).click();
    await expect(sheet(page)).toBeHidden();
    await expect(trigger(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(sheet(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();
    await expect(trigger(page)).toBeFocused();
  });

  test("says so when nothing is listed", async ({ page }) => {
    await page.goto("/?c=shortcuts-sheet&case=empty");
    await trigger(page).click();
    await expect(sheet(page)).toContainText("No shortcuts here.");
    await expect(sheet(page).locator("[data-shortcuts-sheet-group]")).toHaveCount(0);
  });

  test("closed, it offers agents open", async ({ page }) => {
    await page.goto("/?c=shortcuts-sheet&case=all");
    await expectAgentActions(page, "Keyboard shortcuts", ["open", "press"]);
  });

  test("without a trigger it takes no space and the shortcut still opens it", async ({ page }, info) => {
    test.skip(!["react", "web"].includes(layerOf(info)), "Uses the React and Web composition fixtures");
    await page.goto("/?c=shortcuts-sheet&case=triggerless");
    await expect(trigger(page)).toHaveCount(0);
    const gap = await page.locator("#before-sheet").evaluate((before) => {
      const after = document.querySelector("#after-sheet");
      if (!after || !before.parentElement) throw new Error("Missing sheet fixture siblings");
      return {
        actual: after.getBoundingClientRect().left - before.getBoundingClientRect().right,
        expected: Number.parseFloat(getComputedStyle(before.parentElement).columnGap),
      };
    });
    expect(gap.actual).toBeCloseTo(gap.expected);
    await page.keyboard.press("?");
    await expect(sheet(page)).toBeVisible();
  });
});

test.describe("Read Aloud", () => {
  const toggle = (page: Page) => page.locator("#reader [data-read-aloud-part=toggle]");
  const bar = (page: Page) => page.getByRole("group", { name: "Reading controls" });

  test("reads, pauses, changes speed and stops", async ({ page }) => {
    await page.goto("/?c=read-aloud&case=all");
    await expect(toggle(page)).toHaveAccessibleName("Read aloud");
    await expect(bar(page)).toBeHidden();
    await toggle(page).click();
    await expect(toggle(page)).toHaveAccessibleName("Stop reading");
    // The name says what a press does, so a pressed state would read as "Stop reading, pressed".
    await expect(toggle(page)).not.toHaveAttribute("aria-pressed");
    await expect(bar(page)).toBeVisible();
    expect((await speech(page)).find((call) => call.startsWith("speak:"))).toMatch(
      /^speak:Retries now back off/,
    );

    const speed = bar(page).getByRole("button", { name: "Reading speed, 1×" });
    await speed.click();
    await expect(bar(page).getByRole("button", { name: "Reading speed, 1.25×" })).toBeVisible();
    await bar(page).getByRole("button", { name: "Pause" }).click();
    await expect(bar(page).getByRole("button", { name: "Resume" })).toBeVisible();
    await bar(page).getByRole("button", { name: "Resume" }).click();
    expect(await speech(page)).toEqual(expect.arrayContaining(["rate:1.25", "pause", "resume"]));

    // Reading ends with focus on the bar, which leaves, so focus moves to the button.
    await bar(page).getByRole("button", { name: "Pause" }).focus();
    await speech(page, "finish");
    await expect(bar(page)).toBeHidden();
    await expect(toggle(page)).toHaveAccessibleName("Read aloud");
    await expect(toggle(page)).toBeFocused();

    // The next reading starts at the speed chosen.
    await toggle(page).click();
    expect((await speech(page)).at(-1)).toBe("start:1.25");
  });

  test("a failed voice goes back to Read aloud and says so", async ({ page }) => {
    await recordAnnouncements(page);
    await page.goto("/?c=read-aloud&case=all");
    await toggle(page).click();
    await speech(page, "fail");
    await expect(toggle(page)).toHaveAccessibleName("Read aloud");
    await expect
      .poll(() => page.evaluate(() => (window as unknown as Fixture).kindAnnounced))
      .toContain("Couldn't read aloud");
  });

  test("without speech the button is disabled and offers agents nothing to read", async ({ page }) => {
    await page.goto("/?c=read-aloud&case=no-speech");
    await expect(toggle(page)).toHaveAttribute("aria-disabled", "true");
  });

  test("agents read and set the speed", async ({ page }) => {
    await page.goto("/?c=read-aloud&case=all");
    await expectAgentActions(page, "Read aloud", ["read", "setRate"]);
  });
});
