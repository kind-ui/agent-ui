import { expect, test } from "@playwright/test";

// WCAG 2.2 AA for compact controls: every button that shows no text is named, its target (its box, or the hit area
// a `::before` adds) is at least 24 by 24, and a keyboard focus draws a ring. Toggles say whether they're pressed.
for (const path of [
  "/?c=markdown&case=answer",
  "/?c=message&case=all",
  "/?c=feedback&case=all",
  "/?c=queue&case=all",
  "/?c=terminal&case=all",
  "/?c=thread-list&case=all",
  "/?c=sidebar&case=end",
  "/?c=composer&case=full",
]) {
  test(`icon-only controls are named, 24px targets with a focus ring, on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const controls = page.locator('button, [role="button"]').filter({ visible: true });
    const found = await controls.evaluateAll((els) =>
      els
        .filter(
          (el) =>
            !(el as HTMLElement).innerText.trim() &&
            el.getAttribute("aria-hidden") !== "true" &&
            !el.closest('[aria-hidden="true"], [inert]'),
        )
        .map((el) => {
          const box = el.getBoundingClientRect();
          const hit = getComputedStyle(el, "::before");
          const extra = hit.content !== "none" && hit.position === "absolute";
          return {
            name:
              el.getAttribute("aria-label") ?? el.getAttribute("aria-labelledby") ?? el.getAttribute("title"),
            width: Math.max(box.width, extra ? Number.parseFloat(hit.width) || 0 : 0),
            height: Math.max(box.height, extra ? Number.parseFloat(hit.height) || 0 : 0),
            html: el.outerHTML.slice(0, 120),
          };
        }),
    );
    expect(found.length, "the page shows icon-only controls").toBeGreaterThan(0);
    for (const control of found) {
      expect(control.name, control.html).toBeTruthy();
      expect(control.width, control.html).toBeGreaterThanOrEqual(24);
      expect(control.height, control.html).toBeGreaterThanOrEqual(24);
    }
    await page.keyboard.press("Tab");
    const icon = controls.filter({ hasNotText: /\S/ }).first();
    await icon.focus();
    await expect(icon).toBeFocused();
    expect(await icon.evaluate((el) => el.matches(":focus-visible"))).toBe(true);
    await expect(icon).not.toHaveCSS("outline-style", "none");
  });
}

test("Wrap lines and the feedback thumbs say whether they're pressed", async ({ page }) => {
  await page.goto("/?c=markdown&case=answer");
  const wrap = page.getByRole("button", { name: "Wrap lines" }).first();
  await expect(wrap).toHaveAttribute("aria-pressed", "false");
  await wrap.click();
  await expect(wrap).toHaveAttribute("aria-pressed", "true");
  await page.goto("/?c=feedback&case=all");
  const up = page.getByRole("button", { name: "Good response" }).first();
  await expect(up).toHaveAttribute("aria-pressed", "false");
  await up.click();
  await expect(up).toHaveAttribute("aria-pressed", "true");
});

test("a pending shared button keeps its width, and its label stays its name", async ({ page }) => {
  await page.goto("/?c=step&case=list");
  await expect(page.locator('[data-slot="kind-step"]').first()).toHaveAttribute("data-status", /.+/);
  await page.evaluate(() => {
    const row = document.createElement("div");
    row.style.display = "flex";
    row.innerHTML =
      '<button type="button" data-kind-button="primary">Restore checkpoint</button><button type="button" data-kind-button>Cancel</button>';
    document.body.append(row);
  });
  const button = page.getByRole("button", { name: "Restore checkpoint" });
  const neighbor = page.getByRole("button", { name: "Cancel" });
  const idle = await button.boundingBox();
  const idleNeighbor = await neighbor.boundingBox();

  await button.evaluate((el) => {
    el.setAttribute("data-pending", "");
    el.setAttribute("aria-busy", "true");
    el.insertAdjacentHTML(
      "beforeend",
      '<span data-status-mark data-status="running" aria-hidden="true"></span>',
    );
  });

  expect(await button.boundingBox()).toEqual(idle);
  expect(await neighbor.boundingBox()).toEqual(idleNeighbor);
  await expect(button).toHaveCSS("color", "rgba(0, 0, 0, 0)");
  const offCenter = await button.evaluate((el) => {
    const outer = el.getBoundingClientRect();
    const mark = (el.querySelector("[data-status-mark]") as Element).getBoundingClientRect();
    return Math.abs(mark.x + mark.width / 2 - (outer.x + outer.width / 2));
  });
  expect(offCenter).toBeLessThan(1);
});

test("under reduced motion, popups and dialogs only fade as they enter and leave", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?c=step&case=list");
  await expect(page.locator('[data-slot="kind-step"]').first()).toHaveAttribute("data-status", /.+/);
  const scales = await page.evaluate(() =>
    ["data-kind-popup", "data-kind-dialog"].flatMap((kind) =>
      ["data-starting-style", "data-ending-style"].map((state) => {
        const el = document.createElement("div");
        el.setAttribute(kind, "");
        el.setAttribute(state, "");
        document.body.append(el);
        const { scale, transitionProperty } = getComputedStyle(el);
        el.remove();
        return `${kind} ${state}: ${scale} ${transitionProperty}`;
      }),
    ),
  );
  expect(scales).toEqual([
    "data-kind-popup data-starting-style: none opacity",
    "data-kind-popup data-ending-style: none opacity",
    "data-kind-dialog data-starting-style: none opacity",
    "data-kind-dialog data-ending-style: none opacity",
  ]);
});
