import { readdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const examples = readdirSync(
  new URL("../../../packages/agent-ui/tests/fixtures/a2ui/catalogs/basic/v1/examples/", import.meta.url),
)
  .filter((file) => file.endsWith(".json"))
  .map((file) => file.slice(0, -".json".length))
  .sort();

// Its Text goes from `#` to `###`, so its headings skip a level as the agent wrote them.
const skipsLevel = ["live-invitation-builder"];

for (const name of examples) {
  test(`${name} renders with no page error or axe violation`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`/?c=genui&case=example&name=${name}`);
    // axe reads an unset page background as white, whatever the color scheme.
    await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
    await expect(page.locator("[data-slot=kind-surface]").first()).toBeVisible();
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            // A scroll-driven fade never finishes.
            .filter(({ timeline }) => timeline === document.timeline)
            .map((animation) => animation.finished),
        ),
      );
      const { violations } = await new AxeBuilder({ page })
        .include("[data-slot=kind-surface]")
        .disableRules(skipsLevel.includes(name) ? ["heading-order"] : [])
        .analyze();
      expect(
        violations.map((each) => `${each.id}: ${each.nodes.map((node) => node.target).join(", ")}`),
      ).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}
