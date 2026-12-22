import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { parse } from "yaml";

// A2UI's `actions` and `accessibility` conformance suites against a rendered surface: an action fires from a person's
// press on the Button that holds it, and accessibility attributes reach the page's accessibility tree and axe.

type Case = {
  name: string;
  protocolVersion?: string;
  surfaceId?: string;
  sourceComponentId?: string;
  scope?: string;
  dataModel?: unknown;
  metadata?: unknown;
  userActivation?: boolean;
  actionPayload?: Record<string, unknown>;
  expectDispatched?: Record<string, unknown> | null;
  expectError?: { code?: string; category?: string };
  messages?: unknown[];
  assertions?: {
    axeCore?: string[];
    accessibilityTree?: Record<string, Record<string, unknown>>;
  };
};
type Record_ = {
  actions: Record<string, unknown>[];
  errors: { code: string; message: string }[];
  opened: string[];
};

const suite = (name: string): Case[] =>
  parse(
    readFileSync(
      new URL(
        `../../../packages/agent-ui/tests/fixtures/a2ui/conformance/core/${name}.yaml`,
        import.meta.url,
      ),
      "utf8",
    ),
  );

// Each skip names its reason, as `tests/core/genui/skips.mjs` does for the processor suites.
const SKIPS: Record<string, string> = {
  test_action_event_with_data_binding: "States no version (v0.9) and binds with v0.9's `{path}`",
  test_action_event_with_relative_scope: "States no version (v0.9) and binds with v0.9's `{path}`",
  test_action_function_call_local_mutation_no_event_dispatched:
    "Calls a host function no catalog declares; custom functions are outside the profile",
  test_action_function_call_execution_error:
    "Calls a host function no catalog declares; custom functions are outside the profile",
  test_action_event_with_dispatch_metadata:
    "Dispatch metadata comes from the host's call, which a person's press doesn't carry; the processor suite checks it",
  test_action_event_dispatch_metadata_invalid_uax31_key_error:
    "Dispatch metadata comes from the host's call, which a person's press doesn't carry; the processor suite checks it",
  test_action_function_call_open_url_without_user_activation_denied:
    "A press is a person's activation; the processor suite checks a call without one",
};

const BASIC = "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";

async function render(page: Page, messages: unknown[]) {
  await page.addInitScript((value) => Object.assign(window, { kindMessages: value }), messages);
  await page.goto("/?c=genui&case=messages");
  await expect(page.locator("[data-slot=kind-surface]")).toBeAttached();
}
const record = (page: Page) => page.evaluate(() => (window as unknown as { kindRecord: Record_ }).kindRecord);

// The case's action on a Button, under a template at its scope's list when it has one.
function actionSurface(testCase: Case) {
  const surfaceId = testCase.surfaceId ?? "main";
  const source = testCase.sourceComponentId ?? "source";
  const payload = testCase.actionPayload ?? {};
  const action =
    typeof payload.name === "string" && !payload.event && !payload.functionCall
      ? { event: payload }
      : payload;
  const scope = testCase.scope;
  const list = scope?.slice(0, scope.lastIndexOf("/"));
  return [
    {
      version: "1.0",
      createSurface: {
        surfaceId,
        catalogId: BASIC,
        ...(testCase.dataModel !== undefined && { dataModel: testCase.dataModel }),
        components: [
          {
            id: "root",
            component: "Column",
            children: list ? { componentId: source, path: list } : [source],
          },
          { id: source, component: "Button", child: "label", action },
          { id: "label", component: "Text", text: "Run" },
        ],
      },
    },
  ];
}

for (const testCase of suite("actions")) {
  test(`actions: ${testCase.name}`, async ({ page }) => {
    test.skip(testCase.name in SKIPS, SKIPS[testCase.name]);
    await render(page, actionSurface(testCase));
    const index = testCase.scope ? Number(testCase.scope.slice(testCase.scope.lastIndexOf("/") + 1)) : 0;
    const buttons = page.locator("[data-slot=kind-surface-button]");
    if (testCase.expectError) {
      // A malformed action fails when it fires, or as its component arrives; either way it reaches the agent.
      if ((await buttons.count()) > index) await buttons.nth(index).click();
      await expect
        .poll(async () => (await record(page)).errors.map((error) => error.code))
        .toContain(testCase.expectError.code ?? "INVALID_ACTION");
      expect((await record(page)).actions).toEqual([]);
      return;
    }
    await buttons.nth(index).click();
    const want = testCase.expectDispatched;
    if (!want) {
      await expect.poll(async () => (await record(page)).opened.length).toBeGreaterThan(0);
      expect((await record(page)).actions).toEqual([]);
      return;
    }
    await expect.poll(async () => (await record(page)).actions.length).toBe(1);
    const [action] = (await record(page)).actions;
    for (const [key, value] of Object.entries(want)) {
      if (key === "timestampIso8601") expect(Number.isNaN(Date.parse(String(action?.timestamp)))).toBe(false);
      else expect(action?.[key] ?? null, key).toEqual(value);
    }
  });
}

// The role each block takes, so an assertion finds its element by role and name.
const ROLES: Record<string, string> = {
  Button: "button",
  TextField: "textbox",
  CheckBox: "checkbox",
  ChoicePicker: "radiogroup",
  Text: "group",
  Column: "group",
  Card: "group",
};

for (const testCase of suite("accessibility")) {
  test(`accessibility: ${testCase.name}`, async ({ page }) => {
    await render(page, testCase.messages ?? []);
    const rules = testCase.assertions?.axeCore;
    if (rules?.length) {
      const { violations } = await new AxeBuilder({ page })
        .include("[data-slot=kind-surface]")
        .withRules(rules)
        .analyze();
      expect(violations.map((violation) => violation.id)).toEqual([]);
    }
    const components = new Map<string, Record<string, unknown>>();
    for (const message of testCase.messages ?? [])
      for (const component of (message as { createSurface?: { components?: Record<string, unknown>[] } })
        .createSurface?.components ?? [])
        components.set(String(component.id), component);
    for (const [id, want] of Object.entries(testCase.assertions?.accessibilityTree ?? {})) {
      const component = components.get(id) ?? {};
      const role = (want.role as string | undefined) ?? ROLES[String(component.component)] ?? "group";
      const label = (want.label as string | undefined) ?? (component.label as string | undefined);
      // A Text with no label is found by its words.
      const words =
        component.component === "Text" && typeof component.text === "string" ? component.text : undefined;
      const element = label
        ? page.getByRole(role as "button", { name: label, exact: true, includeHidden: true })
        : words
          ? page.locator("[data-slot=kind-surface-text]").filter({ hasText: words })
          : page.getByRole(role as "button", { includeHidden: true }).first();
      if (want.hidden === true) {
        const hidden =
          id === "root" ? page.locator("[data-slot=kind-surface] > [aria-hidden=true]") : element;
        await expect(hidden.first()).toHaveAttribute("aria-hidden", "true");
        await expect(hidden.first()).toHaveAttribute("inert", "");
        continue;
      }
      await expect(element).toHaveCount(1);
      if (want.description)
        await expect(element).toHaveAttribute("aria-description", String(want.description));
      if (want.live) await expect(element).toHaveAttribute("aria-live", String(want.live));
      if (want.checked !== undefined) await expect(element).toBeChecked({ checked: Boolean(want.checked) });
    }
  });
}
