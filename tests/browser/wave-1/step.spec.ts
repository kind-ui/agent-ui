import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";
import { isWebElements, layerOf } from "../layer.js";

type Steps = { kindSteps: { setStatus(id: string, status: string): void; remove(id: string): void } };

const open = async (page: Page, name = "list") => {
  await page.goto(`/?c=step&case=${name}`);
  await expect(page.locator('[data-slot="kind-step"]').first()).toHaveAttribute("data-status", /.+/);
};
const trigger = (page: Page, name: string) => page.getByRole("button", { name });
const step = (page: Page, name: string) => page.getByRole("group", { name });
const setStatus = (page: Page, id: string, status: string) =>
  page.evaluate(([i, s]) => (window as unknown as Steps).kindSteps.setStatus(i, s), [id, status] as const);

test("auto-opens running steps and reflects status", async ({ page }) => {
  await open(page);
  await expect(step(page, "Search the web")).toHaveAttribute("data-open", "");
  await expect(step(page, "Search the web")).toHaveAttribute("data-kind", "tool");
  await expect(trigger(page, "Search the web")).toHaveAttribute("aria-expanded", "true");
  await expect(step(page, "Plan the answer")).not.toHaveAttribute("data-open");
  await setStatus(page, "search", "complete");
  await expect(step(page, "Search the web")).not.toHaveAttribute("data-open");
});

test("beforematch on hidden content opens the step", async ({ page }) => {
  await open(page);
  const content = step(page, "Draft the summary").locator('[data-slot="kind-step-content"]');
  await expect(content).toHaveAttribute("hidden", "until-found");
  await content.evaluate((el) => el.dispatchEvent(new Event("beforematch", { bubbles: true })));
  await expect(step(page, "Draft the summary")).toHaveAttribute("data-open", "");
  await expect(page.getByText("Collapsed text: kumquat.")).toBeVisible();
});

test("lazy content mounts on automatic open, keeps local state and becomes findable", async ({ page }) => {
  await open(page, "lazy");
  const button = trigger(page, "Deferred details");
  const input = page.locator('input[aria-label="Note"]');
  await expect(input).toHaveCount(0);
  await expect(button).not.toHaveAttribute("aria-controls");

  await page.evaluate(() =>
    (window as unknown as { kindStep: { setStatus(status: string): void } }).kindStep.setStatus("running"),
  );
  await expect(input).toBeVisible();
  await expect(button).toHaveAttribute("aria-controls", /.+/);
  await input.fill("Keep this");
  await button.click();
  await expect(input).toBeHidden();
  await expect(input).toHaveCount(1);

  const content = page.locator('[data-slot="kind-step-content"]');
  await content.evaluate((el) => el.dispatchEvent(new Event("beforematch", { bubbles: true })));
  await expect(input).toBeVisible();
  await expect(input).toHaveValue("Keep this");
});

test("Web lazy content remains mounted after reconnect and skips nested owners", async ({
  page,
}, testInfo) => {
  test.skip(!isWebElements(testInfo), "Web Component templates");
  await open(page, "lazy");
  await page.locator("kind-step").evaluate((el) => {
    const child = document.createElement("kind-step");
    child.setAttribute("lazy", "");
    child.innerHTML = "<kind-step-content><template><p>Nested details</p></template></kind-step-content>";
    el.prepend(child);
  });
  const button = trigger(page, "Deferred details");
  const note = page.locator('input[aria-label="Note"]');
  await button.click();
  await expect(note).toBeVisible();
  await expect(page.getByText("Nested details")).toHaveCount(0);
  await note.fill("Kept after reconnect");
  await button.click();
  await page
    .locator("kind-step")
    .first()
    .evaluate(async (el) => {
      const parent = el.parentElement;
      if (!parent) throw new Error("Missing step parent");
      el.remove();
      await new Promise(requestAnimationFrame);
      parent.append(el);
    });
  await expect(button).toHaveAttribute("aria-controls", /.+/);
  await button.click();
  await expect(note).toHaveValue("Kept after reconnect");
});

test("StepList has one Tab stop and arrow, Home, End navigation", async ({ page }) => {
  await open(page);
  await page.keyboard.press("Tab");
  await expect(trigger(page, "Plan the answer")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(trigger(page, "Search the web")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(trigger(page, "Plan the answer")).toBeFocused();
  await page.keyboard.press("End");
  await expect(trigger(page, "Old attempt")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(trigger(page, "Plan the answer")).toBeFocused();
  await expect(page.locator('[data-slot="kind-step-trigger"][tabindex="0"]')).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(step(page, "Plan the answer")).toHaveAttribute("data-open", "");
});

test("removing the focused step moves focus to a sibling trigger", async ({ page }) => {
  await open(page);
  await trigger(page, "Run deploy script").focus();
  await page.evaluate(() => (window as unknown as Steps).kindSteps.remove("approve"));
  await expect(trigger(page, "Fetch changelog")).toBeFocused();
});

test("announces terminal transitions only", async ({ page }) => {
  await open(page);
  const announced = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("[aria-live]")].map((el) => el.textContent ?? "").join("|"),
    );
  for (let i = 0; i < 20; i++) await setStatus(page, "search", "running");
  expect(await announced()).not.toContain("Search the web");
  await setStatus(page, "search", "complete");
  await expect.poll(announced).toContain("Search the web complete");
});

test("durationSeconds sets --kind-step-duration", async ({ page }) => {
  await open(page);
  await expect(step(page, "Search the web")).toHaveCSS("--kind-step-duration", "3s");
});

// Transitions started while the step opens, collected until bindPanel settles the height to `auto`.
const expandedProperties = async (page: Page, title: string) => {
  const content = step(page, title).locator('[data-slot="kind-step-content"]');
  await content.evaluate((el) => {
    const seen: string[] = [];
    (el as HTMLElement & { seen?: string[] }).seen = seen;
    el.addEventListener("transitionstart", (event) => seen.push((event as TransitionEvent).propertyName));
  });
  await trigger(page, title).click();
  await expect(content).toHaveCSS("--kind-step-content-height", "auto");
  return content.evaluate((el) => (el as HTMLElement & { seen?: string[] }).seen ?? []);
};

test("full motion animates height; reduced motion animates no height or transform", async ({ page }) => {
  await open(page);
  expect(await expandedProperties(page, "Draft the summary")).toContain("height");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  expect(await expandedProperties(page, "Draft the summary")).not.toContain("height");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, "reduced");
  const reduced = await expandedProperties(page, "Reduced");
  expect(reduced.filter((p) => p === "height" || p === "transform")).toEqual([]);
});

const motions = (page: Page) =>
  page
    .locator('[data-slot="kind-step-content"]')
    .evaluateAll((panels) => panels.map((panel) => panel.getAttribute("data-motion")));

test("work rows follow the motion of the element around them, as it changes", async ({ page }) => {
  await page.goto("/?c=step&case=disclosure&scope=none");
  await expect.poll(() => motions(page)).toEqual(["none", "none"]);
  await page
    .locator("[data-disclosure-scope]")
    .evaluate((el) => el.setAttribute("data-kind-motion", "reduced"));
  await expect.poll(() => motions(page)).toEqual(["reduced", "reduced"]);
  await page.locator("[data-disclosure-scope]").evaluate((el) => el.removeAttribute("data-kind-motion"));
  await expect.poll(() => motions(page)).toEqual(["auto", "auto"]);
});

test("a step's own motion wins over the scope and reaches the rows inside it", async ({ page }) => {
  await page.goto("/?c=step&case=disclosure&scope=none&motion=reduced");
  await expect(page.locator('[data-slot="kind-step"]').first()).toHaveAttribute(
    "data-kind-motion",
    "reduced",
  );
  await expect.poll(() => motions(page)).toEqual(["reduced", "reduced"]);
  await expect(page.locator('[data-slot="kind-step"]').nth(1)).not.toHaveAttribute("data-kind-motion");
});

test("a conversation's motion reaches the work rows inside it", async ({ page }, testInfo) => {
  test.skip(layerOf(testInfo) !== "react", "the scope is core's; one layer renders it inside a Conversation");
  await page.goto("/?c=step&case=in-conversation");
  await expect(page.locator('[data-slot="kind-conversation"]')).toHaveAttribute("data-kind-motion", "none");
  await expect.poll(() => motions(page)).toEqual(["none", "none"]);
});

test("a scope of none opens a row at once", async ({ page }) => {
  await page.goto("/?c=step&case=disclosure&scope=none");
  await expect.poll(() => motions(page)).toEqual(["none", "none"]);
  await trigger(page, "Read the retry helper").click();
  const content = page.locator('[data-slot="kind-step-content"]').first();
  await expect(content).toHaveCSS("--kind-step-content-height", "auto");
  expect(await content.evaluate((el) => el.getAnimations().length)).toBe(0);
});

const setSingleStatus = (page: Page, status: string) =>
  page.evaluate(
    (s) => (window as unknown as { kindStep: { setStatus(status: string): void } }).kindStep.setStatus(s),
    status,
  );

test("reduced motion stops the chevron and spinner, and a running title never loops", async ({ page }) => {
  const stillness = (name: string) =>
    trigger(page, name).evaluate((el) => {
      const icon = el.querySelector('[data-slot="kind-step-icon"]') as Element;
      const title = el.querySelector('[data-slot="kind-step-title"]') as Element;
      return [
        getComputedStyle(el, "::after").transitionDuration,
        getComputedStyle(icon, "::before").animationName,
        getComputedStyle(title).animationName,
      ];
    });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  await setStatus(page, "draft", "running");
  expect(await stillness("Draft the summary")).toEqual(["0s", "none", "none"]);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await open(page, "reduced");
  await setSingleStatus(page, "running");
  expect(await stillness("Reduced")).toEqual(["0s", "none", "none"]);
});

test("every part names its Step base part", async ({ page }) => {
  await open(page);
  const search = step(page, "Search the web");
  await expect(search).toHaveAttribute("data-step-part", "root");
  for (const part of ["trigger", "icon", "title", "meta", "content", "children"])
    await expect(search.locator(`[data-step-part="${part}"]`)).toHaveCount(1);
  await expect(search.locator('[data-step-part="icon"]')).toHaveAttribute("data-status-mark", "");
});

// Transitions the status mark (and its glyph and spinner) runs after `change`, two frames on.
const markTransitions = async (page: Page, title: string, change: () => Promise<unknown>) => {
  // A step holds its transitions through its first frames (`data-mounting`).
  await expect(page.locator("[data-mounting]")).toHaveCount(0);
  const icon = trigger(page, title).locator("[data-status-mark]");
  await icon.evaluate((el) => {
    const seen: string[] = [];
    (el as HTMLElement & { seen?: string[] }).seen = seen;
    el.addEventListener("transitionrun", (event) => {
      const { propertyName, pseudoElement } = event as TransitionEvent;
      seen.push(`${pseudoElement}${propertyName}`);
    });
  });
  await change();
  await expect(icon).toHaveAttribute("data-status", "complete");
  return icon.evaluate(
    (el) =>
      new Promise<string[]>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => resolve((el as HTMLElement & { seen?: string[] }).seen ?? [])),
        ),
      ),
  );
};

test("the status mark scales at full motion, only fades when reduced, and holds still with none", async ({
  page,
}) => {
  await open(page);
  const full = await markTransitions(page, "Draft the summary", () => setStatus(page, "draft", "complete"));
  expect(full).toContain("::aftertransform");

  await open(page, "reduced");
  const reduced = await markTransitions(page, "Reduced", () => setSingleStatus(page, "complete"));
  expect(reduced).toContain("::afteropacity");
  expect(reduced.filter((each) => each.endsWith("transform"))).toEqual([]);

  await open(page, "none");
  expect(await markTransitions(page, "Instant", () => setSingleStatus(page, "complete"))).toEqual([]);
});

test("has no axe violations", async ({ page }) => {
  await open(page);
  const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
  expect(violations).toEqual([]);
});

test("is a live UI SDK primitive agents can collapse", async ({ page }) => {
  await open(page);
  // `press` is the bridge's own action for a component that holds a button (here, the trigger).
  await expectAgentActions(page, "Search the web", ["collapse", "expand", "press"]);
  await page.evaluate(() =>
    (window as unknown as { agent: { act(input: unknown): Promise<unknown> } }).agent.act({
      steps: [{ ref: "Search the web", action: "collapse" }],
    }),
  );
  await expect(step(page, "Search the web")).not.toHaveAttribute("data-open");
});

test("kind-step exposes live open state and its api", async ({ page }, testInfo) => {
  test.skip(!isWebElements(testInfo), "web elements only");
  await open(page);
  const el = step(page, "Plan the answer");
  type KindStep = HTMLElement & { open: boolean; api: { isOpen(): boolean; collapse(): boolean } };
  expect(await el.evaluate((s: KindStep) => s.open)).toBe(false);
  await el.evaluate((s: KindStep) => {
    s.open = true;
  });
  await expect(el).toHaveAttribute("data-open", "");
  expect(await el.evaluate((s: KindStep) => [s.open, s.api.isOpen()])).toEqual([true, true]);
  await el.evaluate((s: KindStep) => s.api.collapse());
  await expect(el).not.toHaveAttribute("data-open");
});

test("setting kind-step open keeps auto close", async ({ page }, testInfo) => {
  test.skip(!isWebElements(testInfo), "web elements only");
  await open(page);
  const el = step(page, "Draft the summary");
  await el.evaluate((s: HTMLElement & { open: boolean }) => {
    s.open = true;
  });
  await setStatus(page, "draft", "running");
  await setStatus(page, "draft", "complete");
  await expect(el).not.toHaveAttribute("data-open");
});
