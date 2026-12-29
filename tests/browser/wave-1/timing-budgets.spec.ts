import { expect, type Page, test } from "@playwright/test";
import { type Budgets, budgets as react } from "../budgets/react.js";
import { budgets as solid } from "../budgets/solid.js";
import { budgets as svelte } from "../budgets/svelte.js";
import { budgets as vue } from "../budgets/vue.js";
import { budgets as web } from "../budgets/web.js";
import { layerOf } from "../layer.js";

// Timing budgets, in milliseconds, from the same per-layer tables as the count budgets. They run apart from
// `budgets.spec.ts`, whose counting wraps DOM methods and slows every frame it measures.
const tables: Record<string, Partial<Budgets>> = { react, web, vue, svelte, solid };

type Log = { pressed: number; handled: number; frames: [time: number, height: number][] };

// Clicks the row's trigger and returns how long the click's handlers ran and each frame's time after the click, with
// the content's height then. Times start at the `click` event, since the test's pointer input takes tens of
// milliseconds to reach it.
const press = async (page: Page) => {
  await page.evaluate(() => {
    const panel = document.querySelector('[data-slot="kind-step-content"]') as HTMLElement;
    const log: Log = { pressed: 0, handled: 0, frames: [] };
    Object.assign(window, { kindDisclosure: log });
    document.addEventListener(
      "click",
      () => {
        log.pressed = performance.now();
        const tick = () => {
          log.frames.push([performance.now(), panel.getBoundingClientRect().height]);
          if (log.frames.length < 20) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      },
      { capture: true, once: true },
    );
    document.addEventListener("click", () => (log.handled = performance.now()), { once: true });
  });
  await page.getByRole("button", { name: "Read the retry helper" }).click();
  await page.waitForFunction(
    () => (window as unknown as { kindDisclosure: Log }).kindDisclosure.frames.length >= 20,
  );
  const { pressed, handled, frames } = await page.evaluate(
    () => (window as unknown as { kindDisclosure: Log }).kindDisclosure,
  );
  return {
    task: handled - pressed,
    frames: frames.map(([time, height]) => [time - pressed, height] as const),
  };
};

type Frames = readonly (readonly [time: number, height: number])[];

// The longest time between two frames, or between the click and the first frame when `fromClick` is set.
const longestFrame = (frames: Frames, fromClick = true) =>
  Math.max(
    ...frames
      .map(([time], i) => time - (i ? (frames[i - 1] as Frames[number])[0] : 0))
      .slice(fromClick ? 0 : 1),
  );

test(
  "a work row moves in the first frame after a click, with none long",
  { tag: "@timing" },
  async ({ page }, testInfo) => {
    const limit = tables[layerOf(testInfo)]?.disclosureOpen;
    test.skip(!limit, `no ${layerOf(testInfo)} budget for disclosureOpen yet`);
    test.skip(testInfo.project.name.endsWith("-strict"), "StrictMode's double render is development-only");
    if (!limit) return;
    await page.goto("/?c=step&case=disclosure");
    await expect(page.locator('[data-slot="kind-step-content"]').first()).toHaveAttribute(
      "hidden",
      "until-found",
    );
    await expect(page.locator("[data-mounting]")).toHaveCount(0);

    // The first open moves in the first frame drawn. That frame comes later than a later open's, since the browser
    // first paints content it never showed, which takes as long for plain HTML (about 25 ms headless). So the first
    // open budgets the click's own work and the frames after the first.
    const { task, frames: first } = await press(page);
    expect(first[0]?.[1], "the row didn't move in the first frame").toBeGreaterThan(0);
    expect(task).toBeLessThan(16);
    expect(longestFrame(first, false)).toBeLessThan(limit.longestFrame);
    expect(first.at(-1)?.[1]).toBeGreaterThan(100);

    await press(page);
    await expect(page.locator('[data-slot="kind-step-content"]').first()).toHaveAttribute(
      "hidden",
      "until-found",
    );

    const { frames: again } = await press(page);
    if (process.env.KIND_TIMING_LOG)
      console.log(
        layerOf(testInfo),
        `first open: click ${task.toFixed(1)} ms, moved ${first.find(([, h]) => h > 0)?.[0].toFixed(0)} ms, longest frame ${longestFrame(first).toFixed(0)} ms`,
        `| later open: moved ${again.find(([, h]) => h > 0)?.[0].toFixed(0)} ms, longest frame ${longestFrame(again).toFixed(0)} ms`,
      );
    const moved = again.find(([, height]) => height > 0);
    expect(moved, "the row never moved").toBeDefined();
    expect(moved?.[0]).toBeLessThan(limit.firstMove);
    expect(longestFrame(again)).toBeLessThan(limit.longestFrame);
  },
);
