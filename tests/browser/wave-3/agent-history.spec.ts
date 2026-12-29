import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { settled } from "../agent-conformance.js";
import { layerOf } from "../layer.js";

type Fixture = { kindHost: { opened: number; steps: { step: number; reason: string }[] } };

const host = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindHost);

test.beforeEach(async ({ page }) => {
  await page.goto("/?c=history&case=all");
});

test("a past decision shows who decided and when, with no controls", async ({ page }) => {
  const decided = page.locator("#decided");
  await expect(decided.locator('[data-slot="kind-confirmation-outcome"]')).toContainText("Approved");
  const byline = decided.locator('[data-slot="kind-confirmation-byline"]');
  await expect(byline).toContainText("Alex");
  await expect(byline.locator("time")).toHaveAttribute("datetime", "2026-11-17T10:02:00Z");
  await expect(decided.getByRole("button")).toHaveCount(0);
});

test("a request no one can answer keeps its choices disabled and says why", async ({ page }) => {
  const ended = page.locator("#ended");
  await expect(ended.getByRole("button", { name: "Approve" })).toHaveAttribute("aria-disabled", "true");
  await expect(ended.getByRole("button", { name: "Deny" })).toHaveAttribute("aria-disabled", "true");
  await expect(ended.locator('[data-slot="kind-confirmation-note"]')).toHaveText("This run has ended.");
});

test("a decision option that asks for feedback opens a box for it first", async ({ page }) => {
  const options = page.locator("#options");
  await options.getByRole("button", { name: "Revise" }).click();
  const box = options.getByRole("textbox", { name: "Feedback" });
  await expect(box).toBeFocused();
  await expect(options.getByRole("button", { name: "Run it" })).toHaveCount(0);
  await options.getByRole("button", { name: "Cancel" }).click();
  await expect(box).toBeHidden();
  await expect(options.getByRole("button", { name: "Run it" })).toBeVisible();
});

test("a past decision option shows its label and feedback", async ({ page }) => {
  const outcome = page.locator('#revised [data-slot="kind-confirmation-outcome"]');
  await expect(outcome).toContainText("Revise");
  await expect(outcome).toContainText("Use the staging database");
});

test("a past answer shows who answered and when", async ({ page }) => {
  const summary = page.locator('#answered [data-slot="kind-question-summary"]');
  await expect(summary).toContainText("Staging");
  const byline = summary.locator('[data-slot="kind-question-byline"]');
  await expect(byline).toContainText("Alex");
  await expect(byline.locator("time")).toHaveAttribute("datetime", "2026-11-17T10:02:00Z");
});

test("a disabled question can't be answered and says why", async ({ page }) => {
  const locked = page.locator("#locked");
  await expect(locked.getByRole("button", { name: "Submit" })).toHaveAttribute("aria-disabled", "true");
  await expect(locked.locator('[data-slot="kind-question-note"]')).toHaveText(
    "Only the run's owner can answer.",
  );
  await locked.getByText("Production").click();
  await expect(locked.getByRole("radio", { name: "Production" })).not.toBeChecked();
});

test("the chosen option's preview shows under the options", async ({ page }) => {
  const preview = page.locator('#preview [data-slot="kind-question-preview"]');
  await expect(preview).toBeHidden();
  await page.locator("#preview").getByText("Production").click();
  await expect(preview).toHaveText("deploy --env production\n  replicas: 3");
});

test("a controlled step follows the host and reports why it moved", async ({ page }) => {
  const steps = page.locator("#steps");
  await steps.getByRole("button", { name: "Next" }).click();
  await expect(steps.getByRole("textbox")).toBeVisible();
  expect((await host(page)).steps).toEqual([{ step: 1, reason: "next-press" }]);
});

test("a compact notice shows only its body, named by its label", async ({ page }) => {
  const notice = page.locator("#compact-notice");
  await expect(notice).toHaveAttribute("aria-label", "Rate limited");
  await expect(notice).toHaveAttribute("data-compact", "");
  await expect(notice.getByText("Rate limited")).toHaveCount(0);
  await expect(notice).toContainText("Retrying in a moment.");
  const guardrail = page.locator("#compact-guardrail");
  await expect(guardrail).toHaveAttribute("aria-label", "Blocked by policy");
  await expect(guardrail).toContainText("Shell needs approval here.");
});

test("a subagent links to its own view and shows its model and progress", async ({ page }) => {
  const linked = page.locator("#linked");
  await expect(linked.getByRole("link", { name: "Open Code reviewer" })).toHaveAttribute(
    "href",
    "https://example.com/threads/reviewer",
  );
  await expect(linked.locator('[data-step-part="meta"]')).toContainText("GPT-5");
  await expect(linked.locator('[data-step-part="progress"]')).toHaveText("Reading `auth.ts`");
});

test("a subagent that needs attention says so, and Open calls the host", async ({ page }) => {
  const waiting = page.locator("#waiting");
  await expect(waiting).toHaveAttribute("data-attention", "");
  await expect(waiting.locator('[data-step-part="meta"]')).toContainText("Waiting for approval");
  await waiting.getByRole("button", { name: "Open Test runner" }).click();
  expect((await host(page)).opened).toBe(1);
});

test("a web search renders its result through Sources", async ({ page }) => {
  const search = page.locator("#search");
  await expect(search.getByRole("link", { name: /Deploying with zero downtime/ })).toBeVisible();
  await expect(
    search.locator('[data-slot="kind-tool-output"] [data-slot="kind-code-block"]:visible'),
  ).toHaveCount(0);
});

test("an input renderer replaces the input for its kind", async ({ page }) => {
  const input = page.locator('#search [data-slot="kind-tool-input"]');
  await expect(input).toHaveText("Searched for \u201czero downtime deploys\u201d");
  await expect(input.locator('[data-slot="kind-code-block"]:visible')).toHaveCount(0);
});

test("an input renderer's own Code Block keeps what it drew", async ({ page }, testInfo) => {
  test.skip(
    layerOf(testInfo) !== "web",
    "Only Web Components fill in an input's code block over a renderer's.",
  );
  const code = page.locator('#query [data-slot="kind-tool-input"] > kind-code-block');
  await expect(code).toHaveCount(1);
  await expect(code).toHaveAttribute("aria-label", "Query");
  await expect(code).toContainText("select 1");
  await expect(code).not.toContainText("sql");
});

test("a file change shows its paths and line counts, with its wire-item input left out", async ({ page }) => {
  const edit = page.locator("#edit");
  await expect(edit.locator('[data-slot="kind-tool-input"]')).toBeHidden();
  await expect(edit.getByRole("button", { name: /Copy .*input/ })).toHaveCount(0);
  const rows = edit.locator("[data-tool-file-change]");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0).locator("[data-tool-file-path]")).toHaveText("src/auth.ts");
  const counts = rows.nth(0).locator("[data-tool-file-counts]");
  await expect(counts).toHaveAttribute("data-added", "+2");
  await expect(counts).toHaveAttribute("data-removed", "\u22121");
  await expect(rows.nth(0).locator("[data-tool-file-summary]")).toHaveText("2 lines added, 1 line removed");
  const diff = rows.nth(0).locator('[data-slot="kind-code-block"]');
  await expect(diff).toBeVisible();
  await expect(diff).toHaveAttribute("aria-label", "src/auth.ts diff");
  await expect(rows.nth(1).locator("[data-tool-file-summary]")).toHaveText("4 lines added, 2 lines removed");
  await expect(rows.nth(1).locator('[data-slot="kind-code-block"]')).toHaveCount(0);
  await expect(edit.locator("text=item_42")).toHaveCount(0);
});

test("the history page has no accessibility violations", async ({ page }) => {
  await expect(page.locator("#search").getByRole("link").first()).toBeVisible();
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
  expect(violations).toEqual([]);
});
