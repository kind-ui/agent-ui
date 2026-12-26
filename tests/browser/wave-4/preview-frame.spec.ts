import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";
import { allowClipboard, readClipboard } from "../clipboard.js";

const root = (page: Page) => page.locator("#preview");
const view = (page: Page) => root(page).locator("iframe");
const button = (page: Page, name: string) => root(page).getByRole("button", { name, exact: true });

// Another origin than the page's: the same fixture server under its other host name.
const crossOrigin = (page: Page) => new URL(page.url()).origin.replace("localhost", "127.0.0.1");

const load = async (page: Page, name: string, search = "") => {
  await page.goto(`/?c=preview-frame&case=${name}${search}`);
  await expect(root(page)).toBeVisible();
};

test("generated HTML runs in an opaque origin behind the restrictive policy", async ({ page }) => {
  await load(page, "html");
  await expect(root(page)).toHaveAttribute("data-state", "ready");
  await expect(view(page)).toHaveAttribute("sandbox", "allow-scripts allow-forms");
  await expect(view(page)).toHaveAttribute("csp", /^default-src 'none'/);
  await expect(view(page)).toHaveAttribute("title", "Landing page");
  const checks = page.frameLocator("#preview iframe").locator("#checks");
  await expect(checks).toContainText("parent blocked");
  await expect(checks).toContainText("storage blocked");
  await expect(checks).toContainText("csp connect-src");
  await expect(root(page).locator('[data-preview-frame-part="status"]')).toBeHidden();
  // HTML has no URL to show, open or copy.
  await expect(root(page).getByRole("link")).toHaveCount(0);
  await expect(button(page, "Copy URL")).toHaveCount(0);
  expect((await new AxeBuilder({ page }).include("#preview").exclude("iframe").analyze()).violations).toEqual(
    [],
  );
});

test("the widths show the page at a phone's and a tablet's width, and Reload loads it again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await load(page, "html");
  await expect(button(page, "Desktop")).toHaveAttribute("aria-pressed", "true");
  await button(page, "Mobile").click();
  await expect(button(page, "Mobile")).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await view(page).boundingBox())?.width).toBe(390);
  await button(page, "Tablet").click();
  await expect.poll(async () => (await view(page).boundingBox())?.width).toBe(768);
  await expectAgentActions(page, "Landing page", ["reload", "setViewport", "expand"]);
  const checks = page.frameLocator("#preview iframe").locator("#checks");
  await checks.evaluate((el) => {
    el.textContent = "changed";
  });
  await button(page, "Reload").click();
  await expect(checks).toContainText("parent blocked");
});

test("a page on another origin keeps its own origin, with Open in new tab and Copy URL", async ({
  page,
  context,
  browserName,
}) => {
  await allowClipboard(context, browserName);
  await page.goto("/?c=preview-frame&case=scheme");
  const src = `${crossOrigin(page)}/__kind-fixture`;
  await load(page, "url", `&src=${encodeURIComponent(src)}`);
  await expect(root(page)).toHaveAttribute("data-state", "ready");
  await expect(view(page)).toHaveAttribute(
    "sandbox",
    "allow-scripts allow-same-origin allow-forms allow-popups",
  );
  await expect(view(page)).toHaveAttribute("src", src);
  await expect(view(page)).toHaveAttribute("referrerpolicy", "no-referrer");
  await expect(root(page).locator('[data-preview-frame-part="address"]')).toHaveText(src);
  const open = root(page).getByRole("link", { name: "Open in new tab" });
  await expect(open).toHaveAttribute("href", src);
  await expect(open).toHaveAttribute("target", "_blank");
  await expect(open).toHaveAttribute("rel", "noopener noreferrer");
  await button(page, "Copy URL").click();
  await expect.poll(() => readClipboard(page, browserName)).toBe(src);
  await expectAgentActions(page, "Preview", ["reload", "setViewport", "copy", "expand"]);
});

test("a page on this origin is refused, since its scripts could reach the page", async ({ page }) => {
  await load(page, "same-origin");
  await expect(root(page)).toHaveAttribute("data-state", "blocked");
  await expect(root(page)).toContainText("Pages from this site can't be shown in a preview");
  await expect(view(page)).toHaveCount(0);
  await expect(root(page).getByRole("link")).toHaveCount(0);
  await expect(button(page, "Copy URL")).toHaveCount(0);
});

test("a preview without a load event shows a nonblocking notice and can still finish", async ({ page }) => {
  await page.clock.install();
  await page.goto("/?c=preview-frame&case=scheme");
  const src = `${crossOrigin(page)}/delayed-preview`;
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(src, async (route) => {
    await promise;
    await route.fulfill({ contentType: "text/html", body: "<button>Test</button>" });
  });
  try {
    await page.goto(`/?c=preview-frame&case=url&src=${encodeURIComponent(src)}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(root(page)).toHaveAttribute("data-state", "loading");
    await page.clock.fastForward(15_000);
    await expect(root(page)).toHaveAttribute("data-state", "unconfirmed");
    const status = root(page).locator('[data-preview-frame-part="status"]');
    await expect(status).toHaveText("Couldn't confirm that the preview loaded");
    await expect(status).toHaveCSS("pointer-events", "none");
    await expect(view(page)).toBeVisible();
    resolve();
    await expect(root(page)).toHaveAttribute("data-state", "ready");
    await expect(status).toBeHidden();
    await expect(page.frameLocator("#preview iframe").getByRole("button", { name: "Test" })).toBeVisible();
  } finally {
    resolve();
  }
});

test("a URL that isn't http or https is refused", async ({ page }) => {
  await load(page, "scheme");
  await expect(root(page)).toHaveAttribute("data-state", "blocked");
  await expect(root(page)).toContainText("Only http and https pages can be shown here");
  await expect(view(page)).toHaveCount(0);
  // Not even server markup links a refused URL.
  await expect(root(page).getByRole("link")).toHaveCount(0);
});
