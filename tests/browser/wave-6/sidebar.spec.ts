import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";

type Fixture = { kindHost: { changes: { open: boolean; reason: string; source?: string }[] } };

const wide = { width: 1280, height: 800 };
const narrow = { width: 390, height: 844 };

const panel = (page: Page, name = "Chats") => page.getByRole("complementary", { name });
const handle = (page: Page, name = "Chats") => page.getByRole("separator", { name: `Resize ${name}` });
const trigger = (page: Page, name = "Chats") =>
  page.getByRole("button", { name: new RegExp(`^(Hide|Show) ${name}$`) });
const reasons = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as Fixture).kindHost.changes.map(({ open, reason }) => `${open} ${reason}`),
  );
const panelWidth = (page: Page) =>
  page.locator('[data-sidebar-part="panel"]').evaluate((el) => el.getBoundingClientRect().width);
// The slide ends before the next press, so each press starts from a settled panel.
const settled = (page: Page) =>
  page.waitForFunction(
    () =>
      !document.querySelector("[data-animating], [data-starting-style], [data-ending-style]") &&
      document.getAnimations().every((animation) => animation.playState !== "running"),
  );

type Entry = { component: string; label?: string; open?: boolean; expanded?: boolean };
const agentEntry = (page: Page, label: string) =>
  page.evaluate(
    (name) =>
      (window as unknown as { agent: { snapshot(): Entry[] } }).agent
        .snapshot()
        .find((each) => each.component === "kind-sidebar" && each.label === name),
    label,
  );

const load = async (page: Page, name = "all", label = "Chats") => {
  await page.goto(`/?c=sidebar&case=${name}`);
  await expect(trigger(page, label)).toBeVisible();
};

test("the panel's draft survives a trip through the narrow drawer", async ({ page }) => {
  await page.setViewportSize(wide);
  await load(page, "end", "Assistant");
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  await prompt.fill("Summarize the page");
  await page.setViewportSize(narrow);
  await expect(trigger(page, "Assistant")).toHaveAttribute("aria-expanded", "false");
  await trigger(page, "Assistant").click();
  await expect(page.getByRole("dialog", { name: "Assistant" })).toBeVisible();
  await expect(prompt).toHaveText("Summarize the page");

  await prompt.fill("Keep this draft");
  await page.setViewportSize(wide);
  await expect(panel(page, "Assistant")).toBeVisible();
  await expect(prompt).toHaveText("Keep this draft");
  await expect(prompt).toBeFocused();
});

test("the responsive panel and inset keep their DOM and panel scroll position", async ({ page }) => {
  await page.setViewportSize(wide);
  await load(page);
  await page.addStyleTag({ content: 'nav[aria-label="Recent chats"] { min-height: 150vh; }' });
  // By its part, since it's a dialog rather than a landmark while narrow.
  const aside = page.locator('[data-sidebar-part="panel"]');
  const original = await aside.elementHandle();
  const inset = await page.getByRole("main").elementHandle();
  await aside.evaluate((el) => {
    el.scrollTop = 150;
  });
  await expect.poll(() => aside.evaluate((el) => el.scrollTop)).toBe(150);

  await page.setViewportSize(narrow);
  await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
  await trigger(page).click();
  await expect(page.getByRole("dialog", { name: "Chats" })).toBeVisible();
  await settled(page);
  expect(await aside.evaluate((el, previous) => el === previous, original)).toBe(true);
  await expect.poll(() => aside.evaluate((el) => el.scrollTop)).toBe(150);

  await page.setViewportSize(wide);
  await expect(aside).toBeVisible();
  expect(await page.getByRole("main").evaluate((el, previous) => el === previous, inset)).toBe(true);
  expect(await aside.evaluate((el, previous) => el === previous, original)).toBe(true);
  await expect.poll(() => aside.evaluate((el) => el.scrollTop)).toBe(150);
});

test("the drawer honors the top offset", async ({ page }) => {
  await page.setViewportSize(narrow);
  await load(page);
  await page.locator('[data-sidebar-part="root"]').evaluate((root: HTMLElement) => {
    root.style.setProperty("--kind-sidebar-offset", "40px");
  });
  await trigger(page).click();
  await expect(page.getByRole("dialog", { name: "Chats" })).toBeVisible();
  await settled(page);
  await expect
    .poll(() => page.getByRole("dialog", { name: "Chats" }).evaluate((el) => el.getBoundingClientRect().top))
    .toBe(40);
});

test.describe("beside the page", () => {
  test.use({ viewport: wide });

  test("the trigger, Enter on the handle and the shortcut agree on open", async ({ page }) => {
    await load(page);
    const aside = page.locator('[data-sidebar-part="panel"]');
    await expect(panel(page)).toBeVisible();
    await expect(trigger(page)).toHaveAccessibleName("Hide Chats");
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
    await expect(trigger(page)).toHaveAttribute("aria-controls", (await aside.getAttribute("id")) ?? "");
    await expect(trigger(page)).toHaveAttribute("aria-keyshortcuts", /^(Control|Meta)\+B$/);
    await page.evaluate(() => {
      const runs: string[] = [];
      document.addEventListener("transitionrun", (event) => {
        if (event.propertyName === "translate") runs.push(event.propertyName);
      });
      Object.assign(window, { runs });
    });
    const runs = () => page.evaluate(() => (window as unknown as { runs: string[] }).runs.length);

    await trigger(page).click();
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
    await expect(aside).not.toHaveAttribute("data-open");
    await settled(page);
    // Only the trigger and the shortcut slide the panel.
    expect(await runs()).toBeGreaterThan(0);
    const before = await runs();

    await handle(page).focus();
    await page.keyboard.press("Enter");
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
    await expect(aside).toHaveAttribute("data-open", "");
    await settled(page);
    expect(await runs()).toBe(before);

    await page.keyboard.press("ControlOrMeta+b");
    await expect(trigger(page)).toHaveAccessibleName("Show Chats");
    await expect(aside).not.toHaveAttribute("data-open");
    await expect(panel(page)).toBeHidden();
    expect(await reasons(page)).toEqual(["false trigger-press", "true handle", "false shortcut"]);
  });

  test("a slide moves the panel and sets the page's width once", async ({ page }) => {
    await load(page);
    const widths = async (press: () => Promise<void>) => {
      await page.evaluate(() => {
        const seen = new Set<number>();
        const inset = document.querySelector('[data-sidebar-part="inset"]') as HTMLElement;
        const read = () => {
          seen.add(Math.round(inset.getBoundingClientRect().width));
          if (document.querySelector("[data-animating]") || seen.size === 1) requestAnimationFrame(read);
        };
        Object.assign(window, { seen });
        requestAnimationFrame(read);
      });
      await press();
      await settled(page);
      return page.evaluate(() => (window as unknown as { seen: Set<number> }).seen.size);
    };
    expect(await widths(() => trigger(page).click())).toBe(2);
    expect(await widths(() => trigger(page).click())).toBe(2);
  });

  test("the handle resizes within bounds, which hold as the window shrinks", async ({ page }) => {
    await load(page);
    // Percentages of the sidebar: 280px of 1280px, up to 420px.
    await expect(handle(page)).toHaveAttribute("aria-valuenow", "22");
    await expect(handle(page)).toHaveAttribute("aria-valuemax", "33");
    await handle(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect(handle(page)).toHaveAttribute("aria-valuenow", "23");
    for (let i = 0; i < 20; i++) await page.keyboard.press("ArrowRight");
    await expect(handle(page)).toHaveAttribute("aria-valuenow", "33");
    expect(await panelWidth(page)).toBeLessThanOrEqual(420.5);
    for (let i = 0; i < 15; i++) await page.keyboard.press("ArrowLeft");
    await expect(handle(page)).toHaveAttribute("aria-valuenow", "18");
    expect(await panelWidth(page)).toBeGreaterThanOrEqual(220);
    // 18% of a narrower window would be under 220px.
    await page.setViewportSize({ width: 900, height: 800 });
    await expect.poll(() => panelWidth(page)).toBeGreaterThanOrEqual(219.5);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
    expect(await reasons(page)).toEqual([]);
  });

  test("layout changes report the resized panel", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("-react"), "The layout callback fixture is React.");
    await load(page, "layout");
    await handle(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect
      .poll(() =>
        page.evaluate(() => (window as unknown as { sidebarLayouts: { reason: string }[] }).sidebarLayouts),
      )
      .toContainEqual(expect.objectContaining({ reason: "step-key" }));
    const before = await panelWidth(page);
    await page.evaluate(() => (window as unknown as { sidebarRejectLayout(): void }).sidebarRejectLayout());
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => panelWidth(page)).toBe(before);
  });

  test("Web Components report and can cancel a layout change", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("-web"), "Web Components event.");
    await load(page);
    await page.locator("kind-sidebar").evaluate((root) => {
      root.addEventListener("layoutchange", (event) => {
        Object.assign(window, { sidebarLayout: (event as CustomEvent).detail });
        event.preventDefault();
      });
    });
    const before = await panelWidth(page);
    await handle(page).focus();
    await page.keyboard.press("ArrowRight");
    await expect.poll(() => panelWidth(page)).toBe(before);
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { sidebarLayout?: { reason: string } }).sidebarLayout?.reason,
        ),
      )
      .toBe("step-key");
  });

  test("double-click restores the default size without collapsing", async ({ page }) => {
    await load(page);
    await handle(page).focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
    await expect.poll(() => panelWidth(page)).toBeGreaterThan(300);
    await handle(page).dblclick();
    await expect.poll(() => panelWidth(page)).toBeCloseTo(280, 0);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
  });

  test("a sidebar handle resets its size", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("-react"), "The handle fixture is React.");
    await load(page, "reset");
    await handle(page).focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
    await page.evaluate(() => (window as unknown as { sidebarReset(): void }).sidebarReset());
    await expect.poll(() => panelWidth(page)).toBeCloseTo(280, 0);
    await trigger(page).click();
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
    await settled(page);
    await page.evaluate(() => (window as unknown as { sidebarReset(): void }).sidebarReset());
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "true");
    await settled(page);
    await expect.poll(() => panelWidth(page)).toBeCloseTo(280, 0);
  });

  test("changing size bounds refits the panel", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("-react"), "The bounds fixture is React.");
    await load(page, "bounds");
    const bounds = (min: string, max: string) =>
      page.evaluate(
        ([min, max]) => {
          (window as unknown as { sidebarBounds(min: string, max: string): void }).sidebarBounds(min, max);
        },
        [min, max] as const,
      );
    await bounds("320px", "420px");
    await expect.poll(() => panelWidth(page)).toBeCloseTo(320, 0);
    await bounds("220px", "240px");
    await expect.poll(() => panelWidth(page)).toBeCloseTo(240, 0);
  });

  test("Web Components refit when size attributes change", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.name.endsWith("-web"), "Web Components attributes.");
    await load(page);
    await page.locator("kind-sidebar").evaluate((root) => root.setAttribute("min-size", "320px"));
    await expect.poll(() => panelWidth(page)).toBeCloseTo(320, 0);
    await page.locator("kind-sidebar").evaluate((root) => {
      root.setAttribute("min-size", "220px");
      root.setAttribute("max-size", "240px");
    });
    await expect.poll(() => panelWidth(page)).toBeCloseTo(240, 0);
  });

  test("inset spacing and collapsed handle hit area are configurable", async ({ page }) => {
    await load(page);
    await page.locator('[data-sidebar-part="root"]').evaluate((root: HTMLElement) => {
      root.style.setProperty("--kind-sidebar-inset", "12px");
      root.style.setProperty("--kind-sidebar-handle-hit-area", "24px");
    });
    await expect
      .poll(() =>
        page.locator('[data-sidebar-part="inset"]').evaluate((el) => getComputedStyle(el).paddingTop),
      )
      .toBe("12px");
    await trigger(page).click();
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
    await settled(page);
    const hitWidth = await handle(page).evaluate((el) => getComputedStyle(el, "::before").width);
    expect(Number.parseFloat(hitWidth)).toBeGreaterThanOrEqual(24);
  });

  test("a saved width comes back on reload", async ({ page, context }) => {
    await context.clearCookies();
    await load(page, "saved");
    await expect(handle(page)).toHaveAttribute("aria-valuenow", "22");
    await handle(page).focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
    await expect(handle(page)).toHaveAttribute("aria-valuenow", "19");
    await page.reload();
    // Read in the first frame the handle is in the page, before anything could move it.
    const first = await page.evaluate(
      () =>
        new Promise<string | null>((resolve) => {
          const read = () => {
            const el = document.querySelector('[role="separator"]');
            if (el?.hasAttribute("aria-valuenow")) resolve(el.getAttribute("aria-valuenow"));
            else requestAnimationFrame(read);
          };
          read();
        }),
    );
    expect(first).toBe("19");
    await expect(handle(page)).toHaveAttribute("aria-valuenow", "19");
  });

  test("the end panel keeps its draft across collapse and restore", async ({ page }) => {
    await load(page, "end", "Assistant");
    await expect(page.locator('[data-sidebar-part="panel"]')).toHaveAttribute("data-side", "end");
    const prompt = page.getByRole("textbox", { name: "Prompt" });
    await prompt.click();
    await page.keyboard.type("Summarize the page");
    await trigger(page, "Assistant").click();
    await expect(panel(page, "Assistant")).toBeHidden();
    await settled(page);
    await trigger(page, "Assistant").click();
    await expect(prompt).toBeVisible();
    await expect(prompt).toHaveText("Summarize the page");
  });

  // UI SDK's agent bridge reads `open: true` as a popup the page sits behind ("is behind Chats, which is open").
  test("an open panel beside the page isn't a popup to agents", async ({ page }) => {
    await load(page);
    await expect.poll(() => agentEntry(page, "Chats")).toMatchObject({ open: false, expanded: true });
    // The bridge opens a popup to look for a button in it, then closes it again: that collapsed the panel.
    await page.evaluate(() =>
      (window as unknown as { agent: { act(input: unknown): Promise<unknown> } }).agent.act({
        steps: [{ ref: "Chats", action: "press", args: ["Nothing here"] }],
      }),
    );
    await expect(trigger(page)).toHaveAccessibleName("Hide Chats");
  });

  test("an agent closes an open sidebar", async ({ page }) => {
    await load(page);
    await expectAgentActions(page, "Chats", ["collapse"]);
    await page.evaluate(() =>
      (window as unknown as { agent: { act(input: unknown): Promise<unknown> } }).agent.act({
        steps: [{ ref: "Chats", action: "collapse" }],
      }),
    );
    await expect(trigger(page)).toHaveAccessibleName("Show Chats");
    await expectAgentActions(page, "Chats", ["expand"]);
    expect(
      await page.evaluate(() => (window as unknown as Fixture).kindHost.changes.map(({ source }) => source)),
    ).toEqual(["agent"]);
    expect(await reasons(page)).toEqual(["false imperative"]);
  });
});

test.describe("on a narrow screen", () => {
  test.use({ viewport: narrow, hasTouch: true });

  test("only the drawer reads as open over the page to agents", async ({ page }) => {
    await load(page);
    await trigger(page).click();
    await expect(page.getByRole("dialog", { name: "Chats" })).toBeVisible();
    await expect.poll(() => agentEntry(page, "Chats")).toMatchObject({ open: true, expanded: true });
  });

  for (const [name, label, edge] of [
    ["all", "Chats", "left"],
    ["end", "Assistant", "right"],
  ] as const)
    test(`the trigger opens a modal drawer from the ${edge}, ${name}`, async ({ page }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await load(page, name, label);
      const drawer = page.getByRole("dialog", { name: label });
      await expect(trigger(page, label)).toHaveAttribute("aria-expanded", "false");
      await expect(drawer).toBeHidden();
      await expect(handle(page, label)).toHaveCount(0);
      await trigger(page, label).click();
      await expect(drawer).toBeVisible();
      await expect(drawer).toHaveAttribute("aria-modal", "true");
      await settled(page);
      const box = await drawer.boundingBox();
      if (edge === "left") expect(box?.x).toBe(0);
      else expect((box?.x ?? 0) + (box?.width ?? 0)).toBe(narrow.width);
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect(trigger(page, label)).toBeFocused();
      // A sidebar that binds under the breakpoint starts closed without a change.
      expect(await reasons(page)).toEqual(["true trigger-press", "false escape-key"]);

      // Widening gives the panel back beside the page, open as it started.
      await page.setViewportSize(wide);
      await expect(panel(page, label)).toBeVisible();
      await expect(handle(page, label)).toBeVisible();
      await expect(trigger(page, label)).toHaveAttribute("aria-expanded", "true");
      expect(await reasons(page)).toEqual(["true trigger-press", "false escape-key", "true breakpoint"]);
      expect(errors).toEqual([]);
    });

  for (const [name, label, toEdge] of [
    ["all", "Chats", -1],
    ["end", "Assistant", 1],
  ] as const)
    test(`a swipe toward its edge closes the drawer and a short one doesn't, ${name}`, async ({ page }) => {
      await load(page, name, label);
      await trigger(page, label).click();
      const drawer = page.getByRole("dialog", { name: label });
      await expect(drawer).toBeVisible();
      await settled(page);
      const box = await drawer.boundingBox();
      const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
      const swipe = async (distance: number) => {
        const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        for (let step = 1; step <= 10; step++) await page.mouse.move(x + (toEdge * distance * step) / 10, y);
        // Held still before letting go, so it isn't a flick.
        await page.waitForTimeout(100);
        await page.mouse.up();
      };
      await swipe(30);
      await expect(drawer).toBeVisible();
      await swipe((box?.width ?? 0) * 0.6);
      await expect(drawer).toBeHidden();
      expect(await reasons(page)).toEqual(["true trigger-press", "false drag"]);
    });
});

for (const scheme of ["light", "dark"] as const)
  test(`axe passes with the panel open and the drawer open, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.setViewportSize(wide);
    await load(page);
    await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
    await expect(panel(page)).toBeVisible();
    await settled(page);
    // `region` (best practice) refuses the handle, which sits between the panel and the page's landmarks.
    expect((await new AxeBuilder({ page }).disableRules(["region"]).analyze()).violations).toEqual([]);

    await page.setViewportSize(narrow);
    await expect(trigger(page)).toHaveAttribute("aria-expanded", "false");
    await trigger(page).click();
    await expect(page.getByRole("dialog", { name: "Chats" })).toBeVisible();
    await settled(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await reasons(page)).toEqual(["false breakpoint", "true trigger-press"]);
  });
