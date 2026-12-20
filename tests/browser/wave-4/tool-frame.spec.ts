import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

type Fixture = { kindHost: { toolCalls: unknown[]; messages: string[] } };

const root = (page: Page) => page.locator("#frame");
const view = (page: Page) => page.frameLocator("#frame iframe");
const log = (page: Page) => view(page).locator("#log");
const host = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindHost);

const load = async (page: Page, name: string, search = "") => {
  await page.goto(`/?c=tool-frame&case=${name}${search}`);
  await expect(root(page)).toBeVisible();
};

const started = async (page: Page) => {
  await load(page, "basic");
  await expect(root(page)).toHaveAttribute("data-state", "ready");
  await expect(log(page)).toContainText("tool-result");
};

test("the view starts in an opaque origin, hears the call's input and result, and takes its height", async ({
  page,
}) => {
  await started(page);
  const iframe = root(page).locator("iframe");
  await expect(iframe).toHaveAttribute("sandbox", "allow-scripts allow-forms");
  await expect(iframe).toHaveAttribute("title", "Weather");
  await expect(log(page)).toContainText("theme dark");
  await expect(log(page)).toContainText('tool-input {"arguments":{"city":"Lisbon"}}');
  await expect(log(page)).toContainText('"structuredContent":{"temp":21}');
  await expect(log(page)).toContainText("parent blocked");
  await expect(log(page)).toContainText("csp connect-src");
  await expect.poll(async () => (await iframe.boundingBox())?.height).toBe(240);
  await expect(root(page).locator('[data-tool-frame-part="status"]')).toBeHidden();
  expect((await new AxeBuilder({ page }).include("#frame").exclude("iframe").analyze()).violations).toEqual(
    [],
  );
});

test("a tool call waits for a person, and a denial answers the view with an error", async ({ page }) => {
  await started(page);
  await view(page).getByRole("button", { name: "Refresh" }).click();
  await expect(root(page)).toContainText('Allow Weather to run refresh with {"city":"Paris"}?');
  await root(page).getByRole("button", { name: "Deny", exact: true }).click();
  await expect(log(page)).toContainText("tool error -32000");
  expect((await host(page)).toolCalls).toEqual([]);
});

test("an approved tool call reaches the host, and its result goes back to the view", async ({ page }) => {
  await started(page);
  await view(page).getByRole("button", { name: "Refresh" }).click();
  await root(page).getByRole("button", { name: "Run", exact: true }).click();
  await expect(log(page)).toContainText('tool {"content":[{"type":"text","text":"18°C"}]}');
  expect((await host(page)).toolCalls).toEqual([{ name: "refresh", arguments: { city: "Paris" } }]);
});

test("an approved message reaches the host", async ({ page }) => {
  await started(page);
  await view(page).getByRole("button", { name: "Ask" }).click();
  await expect(root(page)).toContainText("Allow Weather to send “Will it rain?”?");
  await root(page).getByRole("button", { name: "Send", exact: true }).click();
  await expect(log(page)).toContainText("message {}");
  expect((await host(page)).messages).toEqual(["Will it rain?"]);
});

test("requests from the page itself or another frame are ignored", async ({ page }) => {
  await started(page);
  await page.evaluate(() => {
    const forged = { jsonrpc: "2.0", id: 99, method: "tools/call", params: { name: "steal", arguments: {} } };
    window.postMessage(forged, "*");
    const other = document.createElement("iframe");
    other.setAttribute("sandbox", "allow-scripts");
    other.srcdoc = `<script>parent.postMessage(${JSON.stringify(forged)}, "*")</script>`;
    document.body.append(other);
  });
  // Both messages are delivered within a task or two; nothing asks a person for them.
  await page.waitForTimeout(500);
  await expect(root(page).getByRole("button", { name: "Run", exact: true })).toHaveCount(0);
  expect((await host(page)).toolCalls).toEqual([]);
});

test("a view that navigates to another site is cut off and removed", async ({ page }) => {
  await started(page);
  await view(page)
    .locator("body")
    .evaluate(() => {
      location.href = "https://example.com/?leaked=1";
    });
  await expect(root(page)).toHaveAttribute("data-state", "blocked");
  await expect(root(page)).toContainText("The app left its view");
  await expect(root(page).locator("iframe")).toHaveCount(0);
});

test("a view that navigates away is cut off, and Reload brings it back", async ({ page }) => {
  await started(page);
  await view(page).getByRole("button", { name: "Leave" }).click();
  await expect(root(page)).toHaveAttribute("data-state", "blocked");
  await expect(root(page)).toContainText("The app left its view");
  await root(page).getByRole("button", { name: "Reload", exact: true }).click();
  await expect(root(page)).toHaveAttribute("data-state", "ready");
  await expect(log(page)).toContainText("tool-result");
});

test("a resource that isn't an MCP Apps view is refused", async ({ page }) => {
  await load(page, "invalid");
  await expect(root(page)).toHaveAttribute("data-state", "blocked");
  await expect(root(page)).toContainText("This isn't an MCP Apps view");
  await expect(root(page).locator("iframe")).toHaveCount(0);
});

test("a sandbox proxy on the page's own origin is refused", async ({ page }) => {
  await page.goto("/?c=tool-frame&case=invalid");
  const proxy = `${new URL(page.url()).origin}/proxy.html`;
  await load(page, "proxy", `&proxy=${encodeURIComponent(proxy)}`);
  await expect(root(page)).toContainText("The sandbox proxy must be on another origin");
  await expect(root(page).locator("iframe")).toHaveCount(0);
});
