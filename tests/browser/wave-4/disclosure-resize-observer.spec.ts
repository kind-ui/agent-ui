import { expect, type Locator, type Page, test } from "@playwright/test";

const watchLoopErrors = (page: Page, observed?: string) =>
  page.evaluateHandle((selector) => {
    const errors: string[] = [];
    window.addEventListener("error", (event) => {
      if (event.message.startsWith("ResizeObserver loop")) errors.push(event.message);
    });
    if (selector) {
      // A host can observe the output wrapper to measure the available space around it.
      const wrapper = document.querySelector(selector);
      if (wrapper) new ResizeObserver(() => {}).observe(wrapper);
    }
    return errors;
  }, observed);

const finishOpening = (content: Locator) =>
  content.evaluate(async (el) => {
    await new Promise(requestAnimationFrame);
    await Promise.allSettled(el.getAnimations().map((animation) => animation.finished));
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });

test("opening a Tool rechecks clipping without ResizeObserver loop errors", async ({ page }) => {
  await page.addInitScript(() => {
    const Observer = window.ResizeObserver;
    let resizing = false;
    window.ResizeObserver = class extends Observer {
      constructor(callback: ResizeObserverCallback) {
        super((entries, observer) => {
          resizing = true;
          try {
            callback(entries, observer);
          } finally {
            resizing = false;
          }
        });
      }
    };
    const height = Object.getOwnPropertyDescriptor(Element.prototype, "clientHeight");
    Object.defineProperty(Element.prototype, "clientHeight", {
      ...height,
      get(this: Element) {
        if (resizing && this.matches('[data-slot="kind-tool-command"]'))
          document.documentElement.setAttribute("data-command-read-during-resize", "");
        return height?.get?.call(this);
      },
    });
  });
  await page.goto("/?c=step-group&case=command");
  const trigger = page.locator('[data-slot="kind-tool-trigger"]');
  const content = page.locator('[data-slot="kind-tool-content"]');
  const toggle = page.getByRole("button", { name: "Show more" });
  await expect(toggle).toBeVisible();
  const style = await page.addStyleTag({
    content: '[data-slot="kind-tool-command"] { max-block-size: none !important; }',
  });
  await expect(toggle).toBeHidden();
  await trigger.click();
  await expect(content).toBeHidden();
  await style.evaluate((el) => el.parentNode?.removeChild(el));

  const errors = await watchLoopErrors(page);
  await trigger.click();
  await expect(toggle).toBeVisible();
  await finishOpening(content);
  expect(await errors.jsonValue()).toEqual([]);
  await expect(page.locator("html")).not.toHaveAttribute("data-command-read-during-resize", "");
});

test("opening a Terminal restores its output height without ResizeObserver loop errors", async ({ page }) => {
  await page.goto("/?c=terminal&case=resizable");
  await expect(page.locator("#stream [data-terminal-resize-panel]")).toBeVisible();
  await page.evaluate(() => {
    const { kindTerminal } = window as unknown as {
      kindTerminal: { set(id: string, next: Record<string, unknown>): void };
    };
    kindTerminal.set("stream", { id: "closed", exitCode: 0, outputHeight: 90 });
  });
  const trigger = page.locator('#closed [data-slot="kind-terminal-trigger"]');
  const content = page.locator('#closed [data-slot="kind-terminal-content"]');
  const wrapper = '#closed [data-slot="kind-terminal-resize"]';
  await expect(trigger).toHaveAttribute("aria-expanded", "false");

  const errors = await watchLoopErrors(page, wrapper);
  await trigger.click();
  const panel = page.locator(`${wrapper} [data-terminal-resize-panel]`);
  await expect.poll(async () => Math.round((await panel.boundingBox())?.height ?? 0)).toBe(90);
  await expect
    .poll(() =>
      page
        .locator(wrapper)
        .evaluate((el) => Number.parseFloat(el.style.getPropertyValue("--kind-terminal-output-height"))),
    )
    .toBeCloseTo(90, 1);
  await finishOpening(content);
  expect(await errors.jsonValue()).toEqual([]);
});
