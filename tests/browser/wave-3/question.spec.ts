import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";
import { isWebElements } from "../layer.js";

type Call = {
  action: string;
  answers: Record<string, unknown>;
  source: string;
  resolve(): void;
  reject(): void;
};
type Fixture = {
  kindHost: { calls: Call[]; permit: boolean };
  kindQuestion: { record(answers: unknown): void };
  kindAnnounced: string[];
  agent: { act(input: unknown): Promise<unknown> };
};

const form = (page: Page) => page.getByRole("form", { name: "Deploy questions" });
const submit = (page: Page) => form(page).getByRole("button", { name: "Submit" });
const skip = (page: Page) => form(page).getByRole("button", { name: "Skip" });
const part = (page: Page, name: string) =>
  page.locator(`#deploy [data-slot="kind-question-${name}"]:not([hidden])`);
const calls = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as Fixture).kindHost.calls.map(({ action, answers, source }) => ({
      action,
      answers,
      source,
    })),
  );
const settle = (page: Page, index: number, outcome: "resolve" | "reject") =>
  page.evaluate(([i, o]) => (window as unknown as Fixture).kindHost.calls[i]?.[o](), [
    index,
    outcome,
  ] as const);
const record = (page: Page, answers: unknown) =>
  page.evaluate((a) => (window as unknown as Fixture).kindQuestion.record(a), answers);
const announced = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindAnnounced);
const act = (page: Page, action: string, args: unknown[] = []) =>
  page.evaluate(
    ([a, i]) =>
      (window as unknown as Fixture).agent
        .act({ steps: [{ ref: "Deploy questions", action: a, args: i }] })
        .then(JSON.stringify, (error: Error) => error.message),
    [action, args] as const,
  );

const open = async (page: Page, name = "all") => {
  // Records each text UI SDK's live regions are given.
  await page.addInitScript(() => {
    const texts: string[] = [];
    Object.assign(window, { kindAnnounced: texts });
    new MutationObserver((mutations) => {
      for (const { target } of mutations) {
        if (target instanceof Element && target.hasAttribute("aria-live") && target.textContent)
          texts.push(target.textContent);
      }
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(`/?c=question&case=${name}`);
  await expect(submit(page)).toBeVisible();
};

const answerRequired = (page: Page) =>
  form(page)
    .getByRole("radio", { name: /Production/ })
    .click();

test("digit shortcuts stay inside the focused choice group", async ({ page }) => {
  await open(page);
  const staging = form(page).getByRole("radio", { name: /Staging/ });
  const production = form(page).getByRole("radio", { name: /Production/ });
  const unit = form(page).getByRole("checkbox", { name: "Unit tests" });
  const note = form(page).getByRole("textbox");

  await staging.focus();
  await page.keyboard.press("Shift+Digit2");
  await expect(production).not.toBeChecked();
  await page.keyboard.press("2");
  await expect(production).toBeChecked();
  await expect(unit).not.toBeChecked();

  await unit.focus();
  await page.keyboard.press("1");
  await expect(unit).toBeChecked();
  await page.keyboard.press("1");
  await expect(unit).not.toBeChecked();
  await note.focus();
  await page.keyboard.press("1");
  await expect(note).toHaveValue("1");
  await expect(production).toBeChecked();
});

test("step mode validates, preserves answers and locks navigation on submit", async ({ page }) => {
  await page.goto("/?c=question&case=steps");
  const next = form(page).getByRole("button", { name: "Next" });
  const back = form(page).getByRole("button", { name: "Back" });
  const production = form(page).getByRole("radio", { name: /Production/ });
  const unit = form(page).getByRole("checkbox", { name: "Unit tests" });
  const secret = form(page).locator('input[type="password"]');
  await expect(part(page, "progress")).toHaveText("Question 1 of 4");
  await expect(next).toBeDisabled();
  await expect(unit).toHaveCount(0);
  await production.focus();
  await page.keyboard.press("2");
  await page.keyboard.press("Enter");
  await expect(part(page, "progress")).toHaveText("Question 2 of 4");
  const checksPrompt = form(page).getByText("Which checks should run first?", { exact: true });
  await expect(checksPrompt).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(unit).toBeFocused();
  await page.keyboard.press("Space");
  await back.click();
  await expect(production).toBeChecked();
  await next.click();
  await expect(checksPrompt).toBeFocused();
  await expect(unit).toBeChecked();
  await next.click();
  await form(page).getByRole("textbox").fill("Ready");
  await next.click();
  await expect(part(page, "progress")).toHaveText("Question 4 of 4");
  await secret.fill("private-key");
  await back.click();
  await expect(form(page).getByRole("textbox")).toHaveValue("Ready");
  await next.click();
  await expect(secret).toHaveValue("private-key");
  await submit(page).click();
  await expect(back).toBeDisabled();
  await expect
    .poll(() => calls(page))
    .toEqual([
      {
        action: "submit",
        answers: { env: "prod", checks: ["unit"], notes: "Ready", key: "private-key" },
        source: "mouse",
      },
    ]);
});

test("a form named by its label, with a group named by each prompt", async ({ page }) => {
  await open(page);
  await expect(form(page)).toHaveAttribute("data-agent-confirm", /.+/);
  await expect(form(page).getByRole("group", { name: "Where should it deploy? Required" })).toBeVisible();
  // The checkbox group inside takes the fieldset's name too, as the radio group does.
  await expect(
    form(page).getByRole("group", { name: "Which checks should run first?" }).first(),
  ).toBeVisible();
  await expect(
    form(page).getByRole("textbox", { name: "Anything the reviewers should know?" }),
  ).toBeVisible();
  await expect(submit(page)).toHaveAttribute("aria-disabled", "true");
  await expect(skip(page)).not.toHaveAttribute("aria-disabled");
});

test("each choice group is one Tab stop, and Enter in the text box adds a line", async ({ page }) => {
  await open(page);
  await page.locator("#above").click();
  await page.keyboard.press("Tab");
  await expect(form(page).getByRole("radio", { name: /Staging/ })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(form(page).getByRole("radio", { name: /Production/ })).toBeChecked();
  await page.keyboard.press("Tab");
  await expect(form(page).getByRole("checkbox", { name: "Unit tests" })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(form(page).getByRole("checkbox", { name: "Unit tests" })).toBeChecked();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const notes = form(page).getByRole("textbox");
  await expect(notes).toBeFocused();
  await page.keyboard.type("One");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Two");
  await expect(notes).toHaveValue("One\nTwo");
  expect(await calls(page)).toEqual([]);
  await expect(submit(page)).not.toHaveAttribute("aria-disabled");
  await submit(page).click();
  expect(await calls(page)).toEqual([
    { action: "submit", answers: { env: "prod", checks: ["unit"], notes: "One\nTwo" }, source: "mouse" },
  ]);
});

test("Enter on a choice submits the form once every required question has an answer", async ({ page }) => {
  await open(page);
  await form(page)
    .getByRole("radio", { name: /Staging/ })
    .focus();
  await page.keyboard.press("Enter");
  expect(await calls(page)).toEqual([]);
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  expect((await calls(page)).map(({ action, answers }) => ({ action, answers }))).toEqual([
    { action: "submit", answers: { env: "staging" } },
  ]);
});

test("Submit then Skip within one task calls the host once", async ({ page }) => {
  await open(page);
  await answerRequired(page);
  await form(page).evaluate((root) => {
    for (const name of ["submit", "skip"])
      root
        .querySelector<HTMLElement>(
          `button[data-slot="kind-question-${name}"], [data-slot="kind-question-${name}"] button`,
        )
        ?.click();
  });
  await expect(submit(page)).toHaveAttribute("aria-disabled", "true");
  await expect(skip(page)).toHaveAttribute("aria-disabled", "true");
  await expect(part(page, "status")).toHaveText("Sending answers");
  // One running mark for one wait: the pressed button's, not the status's.
  await expect(submit(page).locator("[data-kind-pending-mark]")).toBeVisible();
  await expect(skip(page).locator("[data-kind-pending-mark]")).toBeHidden();
  await expect(part(page, "status").locator("[data-status-mark]")).toHaveCount(0);
  expect((await calls(page)).map((call) => call.action)).toEqual(["submit"]);
});

test("a rejected submit keeps every answer and offers it again", async ({ page }) => {
  await open(page);
  await answerRequired(page);
  await form(page).getByRole("checkbox", { name: "End-to-end tests" }).click();
  await form(page).getByRole("textbox").fill("Ship it");
  await submit(page).click();
  await settle(page, 0, "reject");
  await expect(part(page, "error")).toHaveText("Answers not sent. Try again.");
  await expect(submit(page)).not.toHaveAttribute("aria-disabled");
  await expect(form(page).getByRole("radio", { name: /Production/ })).toBeChecked();
  await expect(form(page).getByRole("checkbox", { name: "End-to-end tests" })).toBeChecked();
  await expect(form(page).getByRole("textbox")).toHaveValue("Ship it");
  await expect.poll(() => announced(page)).toEqual(["Answers not sent"]);
  await submit(page).click();
  await expect(part(page, "error")).toHaveCount(0);
  expect((await calls(page))[1]?.answers).toEqual({ env: "prod", checks: ["e2e"], notes: "Ship it" });
});

test("the recorded answers replace the form, and only the page below moves, by the height difference", async ({
  page,
}) => {
  await open(page);
  const top = (id: string) =>
    page.evaluate((i) => document.getElementById(i)?.getBoundingClientRect().top, id);
  const height = () => form(page).evaluate((el) => el.getBoundingClientRect().height);
  const above = await top("above");
  const below = await top("below");
  const before = await height();
  await answerRequired(page);
  await submit(page).focus();
  await page.keyboard.press("Enter");
  await settle(page, 0, "resolve");
  await expect(part(page, "status")).toBeVisible();
  await record(page, { env: "prod", notes: "Ship it" });
  await expect(part(page, "summary")).toBeVisible();
  await expect(part(page, "summary")).toBeFocused();
  await expect(part(page, "summary").locator("dd")).toHaveText(["Production", "No answer", "Ship it"]);
  await expect(part(page, "summary")).toContainText("Answered");
  await expect(form(page).getByRole("button")).toHaveCount(0);
  expect(await top("above")).toBe(above);
  expect(await top("below")).toBeCloseTo((below ?? 0) + (await height()) - before, 0);
  await expect.poll(() => announced(page)).toEqual(["Answered"]);
});

test("a change the owner refuses goes back, and Submit sends what the owner holds", async ({ page }) => {
  await page.goto("/?c=question&case=refused");
  const radio = (name: RegExp) => form(page).getByRole("radio", { name });
  await expect(radio(/Staging/)).toBeChecked();
  await radio(/Production/).click();
  await expect(radio(/Staging/)).toBeChecked();
  await form(page).getByRole("checkbox", { name: "Unit tests" }).click();
  await expect(form(page).getByRole("checkbox", { name: "Unit tests" })).not.toBeChecked();
  await page.evaluate(() => (window as unknown as { kindRefuse(next: boolean): void }).kindRefuse(false));
  await radio(/Production/).click();
  await expect(radio(/Production/)).toBeChecked();
  await submit(page).click();
  expect((await calls(page))[0]?.answers).toEqual({ env: "prod" });
});

// UI SDK marks a whole component, so while `agentConfirm` is on every action of it needs a person.
test("an agent answers and submits once a person allows it", async ({ page }) => {
  await open(page);
  await expectAgentActions(page, "Deploy questions", ["select", "setText", "skip"]);
  expect(await act(page, "select", ["env", "prod"])).toContain("The person said no");
  await expect(form(page).getByRole("radio", { name: /Production/ })).not.toBeChecked();
  await page.evaluate(() => {
    (window as unknown as Fixture).kindHost.permit = true;
  });
  expect(await act(page, "select", ["region", "eu"])).not.toContain('"ok":true');
  expect(await act(page, "select", ["env", "prod"])).toContain('"ok":true');
  await expect(form(page).getByRole("radio", { name: /Production/ })).toBeChecked();
  await expectAgentActions(page, "Deploy questions", ["select", "setText", "submit", "skip"]);
  expect(await calls(page)).toEqual([]);
  const submitted = act(page, "submit");
  await expect.poll(() => calls(page)).toHaveLength(1);
  await settle(page, 0, "resolve");
  expect(await submitted).toContain('"ok":true');
  expect(await calls(page)).toEqual([{ action: "submit", answers: { env: "prod" }, source: "agent" }]);
});

test("with reduced motion the summary only fades", async ({ page }) => {
  // Records the properties each animation of the summary moves.
  await page.addInitScript(() => {
    const moved: string[] = [];
    Object.assign(window, { kindMoved: moved });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (keyframes, options) {
      if (this.matches('[data-slot="kind-question-summary"]') && keyframes)
        for (const frame of Array.isArray(keyframes) ? keyframes : [keyframes])
          moved.push(...Object.keys(frame).filter((key) => !["offset", "easing", "composite"].includes(key)));
      return animate.call(this, keyframes, options);
    };
  });
  await open(page, "reduced");
  await record(page, {});
  await expect(part(page, "summary")).toContainText("Skipped");
  await expect
    .poll(() => page.evaluate(() => [...new Set((window as unknown as { kindMoved: string[] }).kindMoved)]))
    .toEqual(["opacity"]);
});

test("new questions with the same content keep the focused choice", async ({ page }, testInfo) => {
  test.skip(!isWebElements(testInfo), "web elements only");
  await open(page);
  const unit = form(page).getByRole("checkbox", { name: "Unit tests" });
  await unit.focus();
  await page.evaluate(() => {
    const question = document.querySelector("kind-question");
    if (question) question.questions = JSON.parse(JSON.stringify(question.questions));
  });
  await expect(unit).toBeFocused();
});

test("the recorded answers settle when the host sets another property after them", async ({
  page,
}, testInfo) => {
  test.skip(!isWebElements(testInfo), "web elements only");
  await open(page);
  await record(page, { env: "prod" });
  await expect(part(page, "summary")).toBeVisible();
  await page.evaluate(() => {
    const question = document.querySelector("kind-question");
    if (question) question.canSkip = false;
  });
  // The summary's rows redrawn by the second change used to redraw it again, without end.
  await expect(part(page, "summary").locator("dd").first()).toHaveText("Production");
  expect(await page.evaluate(() => new Promise((resolve) => setTimeout(() => resolve("idle"), 50)))).toBe(
    "idle",
  );
});

test("a written item replaces the one the element added, and one written empty is filled in", async ({
  page,
}, testInfo) => {
  test.skip(!isWebElements(testInfo), "web elements only");
  await open(page);
  await page.evaluate(() => {
    const form = document.querySelector("kind-question form");
    const env = document.createElement("kind-question-item");
    env.setAttribute("value", "env");
    form?.prepend(env);
  });
  await expect(page.locator('kind-question-item[value="env"]')).toHaveCount(1);
  await expect(form(page).getByRole("radio")).toHaveCount(2);
  await expect(form(page).getByRole("group", { name: "Where should it deploy? Required" })).toBeVisible();
});

test("a button written without a label span gets its label", async ({ page }, testInfo) => {
  test.skip(!isWebElements(testInfo), "web elements only");
  await open(page);
  await page.evaluate(() => {
    for (const part of document.querySelectorAll("kind-question-submit, kind-question-skip"))
      part.innerHTML = "<button></button>";
  });
  await expect(form(page).locator("kind-question-submit button")).toHaveText("Submit");
  await expect(form(page).locator("kind-question-skip button")).toHaveText("Skip");
});

test("a written item's radio group keeps the name the page gave it", async ({ page }, testInfo) => {
  test.skip(!isWebElements(testInfo), "web elements only");
  await open(page);
  await page.evaluate(() => {
    const env = document.createElement("kind-question-item");
    env.setAttribute("value", "env");
    env.innerHTML = `<kind-question-prompt>Where?</kind-question-prompt><kind-question-choices><kind-internal-radio>
      <ui-radio-group aria-label="Deploy target"><label><ui-radio value="prod"><ui-radio-indicator></ui-radio-indicator></ui-radio>Production</label></ui-radio-group>
    </kind-internal-radio></kind-question-choices>`;
    document.querySelector("kind-question form")?.prepend(env);
  });
  await expect(form(page).getByRole("radiogroup", { name: "Deploy target" })).toBeVisible();
});

const SECRET = "sk-live-4242-secret";
const typed = (page: Page) => page.getByRole("form", { name: "Report settings" });
const typedSubmit = (page: Page) => typed(page).getByRole("button", { name: "Submit" });
const box = (page: Page, name: string) => typed(page).getByRole("textbox", { name, exact: true });
const itemError = (page: Page, prompt: string) =>
  typed(page)
    .getByRole("group", { name: new RegExp(`^${prompt}( Required)?$`) })
    .locator('[data-slot="kind-question-item-error"]:not([hidden])');
const actTyped = (page: Page, action: string, args: unknown[] = []) =>
  page.evaluate(
    ([a, i]) =>
      (window as unknown as Fixture).agent
        .act({ steps: [{ ref: "Report settings", action: a, args: i }] })
        .then(JSON.stringify, (error: Error) => error.message),
    [action, args] as const,
  );
// Everything a page could leak a secret through: its markup, its text, the agent's view, and storage.
const leaks = (page: Page) =>
  page.evaluate((secret) => {
    const agent = (window as unknown as { agent: { snapshot(): unknown } }).agent;
    return [
      document.documentElement.outerHTML,
      document.body.textContent ?? "",
      JSON.stringify(agent.snapshot()),
      JSON.stringify({ ...localStorage }),
      JSON.stringify({ ...sessionStorage }),
    ].filter((place) => place.includes(secret)).length;
  }, SECRET);

const fillTyped = async (page: Page) => {
  await box(page, "Email").fill("me@example.com");
  await box(page, "Seats").fill("4");
  await page.locator('#typed [data-slot="password-input-control"]').fill(SECRET);
};

test("typed fields say why an answer doesn't fit, and Submit waits until every one does", async ({
  page,
}) => {
  await page.goto("/?c=question&case=typed");
  await expect(typedSubmit(page)).toHaveAttribute("aria-disabled", "true");
  await expect(typed(page)).toHaveAccessibleDescription("Reports server asks for these settings.");
  await box(page, "Email").fill("me@");
  await box(page, "Website").fill("example.com");
  await box(page, "Seats").fill("70");
  await box(page, "Seats").press("Tab");
  await box(page, "Budget").fill("-1");
  await page.locator('#typed [data-slot="password-input-control"]').fill("short");
  for (const region of ["United States", "Europe", "Asia Pacific"])
    await typed(page).getByRole("checkbox", { name: region }).click();
  await expect(itemError(page, "Email")).toHaveText("Enter an email address");
  await expect(itemError(page, "Website")).toHaveText("Enter a full URL, like https://example.com");
  await expect(itemError(page, "Budget")).toHaveText("Enter a number of 0 or more");
  await expect(itemError(page, "Regions")).toHaveText("Choose at most 2");
  await expect(itemError(page, "API key")).toHaveText("Use at least 8 characters");
  // A whole number is clamped by Number Input as it's committed, so it never reads out of range.
  await expect(box(page, "Seats")).toHaveValue("50");
  await expect(typed(page).getByRole("group", { name: "Email Required" })).toHaveAccessibleDescription(
    "Where the report goes. Enter an email address",
  );
  await expect(typedSubmit(page)).toHaveAttribute("aria-disabled", "true");
  await box(page, "Email").fill("me@example.com");
  await box(page, "Website").fill("https://example.com");
  await box(page, "Budget").fill("12.5");
  await typed(page).getByRole("checkbox", { name: "Asia Pacific" }).click();
  await page.locator('#typed [data-slot="password-input-control"]').fill(SECRET);
  await typed(page).getByRole("switch", { name: "Email me when it's done" }).click();
  const date = typed(page).getByRole("group", { name: "Start date" });
  await date.getByRole("spinbutton").first().click();
  await page.keyboard.type("12182026");
  await expect(itemError(page, "Email")).toHaveCount(0);
  await expect(typedSubmit(page)).not.toHaveAttribute("aria-disabled");
  await typedSubmit(page).click();
  expect(await calls(page)).toEqual([
    {
      action: "submit",
      answers: {
        email: "me@example.com",
        site: "https://example.com",
        seats: "50",
        budget: "12.5",
        regions: ["us", "eu"],
        key: SECRET,
        notify: "true",
        start: "2026-12-18",
      },
      source: "mouse",
    },
  ]);
});

test("a secret stays out of the page, the value, the agent's view and the recorded answers", async ({
  page,
}) => {
  await page.goto("/?c=question&case=typed");
  await fillTyped(page);
  const field = page.locator('#typed [data-slot="password-input-control"]');
  await expect(field).toHaveAttribute("type", "password");
  await typed(page).getByRole("button", { name: "Show secret" }).click();
  await expect(field).toHaveAttribute("type", "text");
  await expect(field).toHaveValue(SECRET);
  expect(await leaks(page)).toBe(0);
  // A person types a secret: an agent can't, and `value` never holds one.
  await page.evaluate(() => {
    (window as unknown as Fixture).kindHost.permit = true;
  });
  expect(await actTyped(page, "setText", ["key", "sk-agent"])).not.toContain('"ok":true');
  // Nor through the Password Input's own `setValue`, which the agent doesn't see.
  expect(
    await page.evaluate(() =>
      JSON.stringify((window as unknown as { agent: { snapshot(): unknown } }).agent.snapshot()),
    ),
  ).not.toContain('"password-input"');
  await typedSubmit(page).click();
  const [call] = await calls(page);
  expect(call?.answers.key).toBe(SECRET);
  await page.evaluate(() => {
    const host = (window as unknown as Fixture).kindHost;
    (window as unknown as Fixture).kindQuestion.record(host.calls[0]?.answers);
    host.calls[0]?.resolve();
  });
  await expect(page.locator('#typed [data-slot="kind-question-summary"]')).toContainText("API key");
  await expect(page.locator('#typed [data-slot="kind-question-summary"] dd').last()).toHaveText("Provided");
  expect(await leaks(page)).toBe(0);
});

test("Escape dismisses the questions without Submit or Skip, as MCP's cancel", async ({ page }) => {
  await page.goto("/?c=question&case=typed");
  await expectAgentActions(page, "Report settings", ["select", "setText", "skip", "cancel"]);
  await box(page, "Email").fill("me@example.com");
  await page.locator('#typed [data-slot="password-input-control"]').fill(SECRET);
  await page.keyboard.press("Escape");
  expect(await calls(page)).toEqual([
    { action: "cancel", answers: { email: "me@example.com" }, source: "keyboard" },
  ]);
  await expect(page.locator('#typed [data-slot="kind-question-status"]')).toHaveText("Dismissing");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe reports no violations in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await open(page);
    // A CSS locator, since Playwright's role query on a UI SDK radio before axe crashes Firefox.
    await page.locator("#deploy label", { hasText: "Production" }).click();
    await page.waitForFunction(() =>
      document.getAnimations().every((animation) => animation.playState !== "running"),
    );
    // The fixture page has no background of its own, which axe reads as white.
    await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
    const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
    expect(violations).toEqual([]);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`axe reports no violations on typed fields in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/?c=question&case=typed");
    await box(page, "Email").fill("me@");
    await expect(itemError(page, "Email")).toBeVisible();
    await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
    const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
    expect(violations).toEqual([]);
  });
}
