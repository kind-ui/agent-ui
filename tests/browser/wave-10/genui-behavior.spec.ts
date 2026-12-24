import { expect, type Page, test } from "@playwright/test";
import { act, expectSameAsPerson, host } from "../agent-conformance.js";

type Fixture = {
  kindGenui: {
    steps: number;
    /** Each step's message: `createSurface`, `updateComponents` or `updateDataModel`. */
    kinds: string[];
    step(): void;
    finish(): void;
    update(index: number, name: string): void;
    actions: { action: { name: string; context: Record<string, unknown> }; source: string }[];
    resolve(): void;
    fail(): void;
    reply(): void;
    branch(index: number): void;
  };
};
const call = (
  page: Page,
  method: "step" | "finish" | "update" | "resolve" | "fail" | "reply" | "branch",
  ...args: unknown[]
) =>
  page.evaluate(
    ([method, args]) =>
      ((window as unknown as Fixture).kindGenui[method] as (...values: unknown[]) => void)(...args),
    [method, args] as const,
  );

// Streaming rules (design §13): measured after every message of an example streamed one component at a time.
type Frame = {
  blocks: number;
  ids: number[];
  boxes: Record<number, [number, number, number, number]>;
  text: string;
};

async function frame(page: Page): Promise<Frame> {
  return page.evaluate(() => {
    const win = window as unknown as { kindIds?: WeakMap<Element, number>; kindNext?: number };
    win.kindIds ??= new WeakMap();
    const surface = document.querySelector("[data-slot=kind-surface]") as HTMLElement;
    const blocks = [...surface.querySelectorAll<HTMLElement>("[data-slot^=kind-surface-]")].filter(
      (el) => !/kind-surface-(pending|error|list-item)$/.test(el.dataset.slot ?? ""),
    );
    const origin = surface.getBoundingClientRect();
    const boxes: Frame["boxes"] = {};
    const ids = blocks.map((el) => {
      let id = win.kindIds?.get(el);
      if (id === undefined) {
        id = win.kindNext = (win.kindNext ?? 0) + 1;
        win.kindIds?.set(el, id);
      }
      // Layout boxes, which an entrance's transform doesn't move.
      let top = 0;
      let left = 0;
      for (
        let node: HTMLElement | null = el;
        node && node !== surface.offsetParent;
        node = node.offsetParent as HTMLElement
      )
        if (node) {
          top += node.offsetTop;
          left += node.offsetLeft;
        }
      boxes[id] = [top - origin.top, left - origin.left, el.offsetWidth, el.offsetHeight];
      return id;
    });
    return { blocks: blocks.length, ids, boxes, text: surface.innerText };
  });
}

// Which earlier blocks may move when one mounts: its ancestors, which grow around it, and the siblings in a Row
// it joins, which flex shares out again.
const movable = (page: Page, added: number[]) =>
  page.evaluate((added) => {
    const win = window as unknown as { kindIds: WeakMap<Element, number> };
    const all = [...document.querySelectorAll("[data-slot^=kind-surface-]")];
    const byId = new Map(all.map((el) => [win.kindIds.get(el), el]));
    const free = new Set<number>();
    for (const id of added) {
      const el = byId.get(id);
      if (!el) continue;
      for (const other of all) {
        const otherId = win.kindIds.get(other);
        if (otherId === undefined) continue;
        if (other.contains(el)) free.add(otherId);
        const row = el.closest("[data-slot=kind-surface-row], [data-slot=kind-surface-list]");
        if (row?.contains(other)) free.add(otherId);
        // Blocks after the new one in document order may move.
        if (el.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) free.add(otherId);
      }
    }
    return [...free];
  }, added);

for (const { name, width } of [
  "login-form",
  "track-list",
  "scaffold-row-layout",
  "financial-data-grid",
  "flight-status",
  "live-invitation-builder",
].flatMap((name) => [1280, 390].map((width) => ({ name, width })))) {
  test(`${name} at ${width}px streams by the rules: whole envelopes, no placeholders, nothing above moves or mounts twice`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/?c=genui&case=stream&name=${name}`);
    const { steps, kinds } = await page.evaluate(() => {
      const { steps, kinds } = (window as unknown as Fixture).kindGenui;
      return { steps, kinds };
    });
    // Rule 1: nothing renders before root; the typing indicator holds the place.
    let previous = await frame(page);
    expect(previous.blocks).toBe(0);
    await expect(page.locator("[data-slot=kind-surface-pending]")).toBeVisible();
    for (let step = 0; step < steps; step++) {
      await call(page, "step");
      const next = await frame(page);
      // Rules 5 and 6: no block that was there left or mounted again.
      for (const id of previous.ids)
        expect(next.ids, `step ${step + 1}: block ${id} stays mounted`).toContain(id);
      const added = next.ids.filter((id) => !previous.ids.includes(id));
      // Data changes the blocks bound to it, which may grow; the rule is about the nodes components add.
      const free = new Set(await movable(page, added));
      for (const id of kinds[step] === "updateComponents" ? previous.ids : [])
        if (!free.has(id))
          expect(next.boxes[id], `step ${step + 1}: block ${id} keeps its place and size`).toEqual(
            previous.boxes[id],
          );
      // Rules 2 and 3: no placeholder text for a child or a value that hasn't arrived.
      expect(next.text).not.toMatch(/\b(undefined|null|NaN|Placeholder)\b/);
      // Rule 2: the typing indicator stays last while streaming.
      await expect(page.locator("[data-slot=kind-surface] > :last-child")).toHaveAttribute(
        "data-slot",
        "kind-surface-pending",
      );
      previous = next;
    }
    await call(page, "finish");
    await expect(page.locator("[data-slot=kind-surface-pending]")).toHaveCount(0);
  });
}

test("rule 4: a template row enters once, as it mounts, and its earlier rows don't play again", async ({
  page,
}) => {
  await page.goto("/?c=genui&case=stream&name=track-list");
  const steps = await page.evaluate(() => (window as unknown as Fixture).kindGenui.steps);
  await page.evaluate(() => {
    const win = window as unknown as { kindEntrances: Element[] };
    win.kindEntrances = [];
    new MutationObserver(() => {
      for (const animation of document.getAnimations()) {
        const target = (animation.effect as KeyframeEffect | null)?.target;
        if (target && !win.kindEntrances.includes(target)) win.kindEntrances.push(target);
      }
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });
  for (let step = 0; step < steps; step++) await call(page, "step");
  const entered = await page.evaluate(() => {
    const win = window as unknown as { kindEntrances: Element[] };
    return win.kindEntrances.filter((el) => el.matches("[data-slot^=kind-surface-]")).length;
  });
  const blocks = await page.locator("[data-slot^=kind-surface-]:not([data-slot$=-pending])").count();
  expect(entered).toBeGreaterThan(0);
  expect(entered).toBeLessThanOrEqual(blocks);
});

test("rule 6: a data update changes a block in place", async ({ page }) => {
  await page.goto("/?c=genui&case=rows&n=10");
  const row = page.locator("[data-slot=kind-surface-text]").nth(6);
  await expect(row).toHaveText("Item 4");
  await row.evaluate((el) => Object.assign(window, { kindRow: el }));
  await call(page, "update", 3, "Changed");
  await expect(row).toHaveText("Changed");
  expect(await row.evaluate((el) => el === (window as unknown as { kindRow: Element }).kindRow)).toBe(true);
});

const open = (path: string) => async (page: Page) => {
  await page.goto(path);
  await expect(page.locator("[data-slot=kind-surface-button]")).toBeVisible();
  // The Slider loads on first use.
  await expect(page.getByRole("slider")).toBeVisible();
};
const book = (page: Page) => page.getByRole("button", { name: "Book" });

test("a press sends the button's event once, with the fields' values, and waits for the reply", async ({
  page,
}) => {
  await open("/?c=genui&case=action")(page);
  await expect(book(page)).toHaveAttribute("aria-disabled", "true");
  await page.getByRole("textbox", { name: "Name" }).fill("Ada");
  await page.getByRole("textbox", { name: "Email" }).fill("ada@example.com");
  await page.getByRole("radio", { name: "Terrace" }).click();
  await page.getByRole("checkbox", { name: "Birthday" }).click();
  await page.getByRole("checkbox", { name: "Text me a reminder" }).click();
  await expect(book(page)).not.toHaveAttribute("aria-disabled");
  await book(page).click();
  // A second press while the first waits, as a double click would.
  await book(page).click({ force: true });
  const { actions } = await page.evaluate(() => (window as unknown as Fixture).kindGenui);
  expect(actions).toHaveLength(1);
  expect(actions[0]?.action.name).toBe("book");
  expect(actions[0]?.action.context).toEqual({
    name: "Ada",
    email: "ada@example.com",
    guests: 2,
    seating: ["terrace"],
    extras: ["birthday"],
    remind: true,
  });
  await expect(book(page)).toHaveAttribute("data-pending", "");
  await expect(book(page)).toHaveAttribute("aria-disabled", "true");
  await call(page, "resolve");
  await expect(book(page)).not.toHaveAttribute("data-pending");
});

test("a check's message shows once the person changed the field", async ({ page }) => {
  await open("/?c=genui&case=action")(page);
  const email = page.getByRole("textbox", { name: "Email" });
  await expect(page.getByText("Enter an email address")).toHaveCount(0);
  await email.fill("not an email");
  await expect(page.getByText("Enter an email address")).toBeVisible();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toHaveAccessibleDescription("Enter an email address");
});

test("a failed turn leaves the surface live, so the person can press again", async ({ page }) => {
  await open("/?c=genui&case=action")(page);
  await page.getByRole("textbox", { name: "Name" }).fill("Ada");
  await book(page).click();
  await call(page, "fail");
  await expect(book(page)).not.toHaveAttribute("aria-disabled");
  await book(page).click();
  expect((await page.evaluate(() => (window as unknown as Fixture).kindGenui)).actions).toHaveLength(2);
});

test("a read-only surface keeps its values readable and sends nothing", async ({ page }) => {
  await open("/?c=genui&case=action")(page);
  await page.getByRole("textbox", { name: "Name" }).fill("Ada");
  await call(page, "reply");
  const name = page.getByRole("textbox", { name: "Name" });
  await expect(name).toHaveValue("Ada");
  await expect(name).toHaveAttribute("readonly", "");
  await expect(book(page)).toHaveAttribute("aria-disabled", "true");
  await book(page).click({ force: true });
  expect((await page.evaluate(() => (window as unknown as Fixture).kindGenui)).actions).toHaveLength(0);
  await expect(page.locator("[data-slot=kind-surface]")).toHaveAttribute("data-read-only", "");
});

test("only the surface in the latest answer on the shown branch is live", async ({ page }) => {
  await page.goto("/?c=genui&case=turns");
  const surface = (index: number) => page.locator(`#surface-${index}`);
  await expect(surface(0)).toHaveAttribute("data-read-only", "");
  await expect(surface(1)).not.toHaveAttribute("data-read-only");
  await call(page, "branch", 0);
  await expect(surface(0)).not.toHaveAttribute("data-read-only");
  await expect(surface(1)).toHaveAttribute("data-read-only", "");
  await call(page, "reply");
  await expect(surface(0)).toHaveAttribute("data-read-only", "");
  await expect(surface(1)).toHaveAttribute("data-read-only", "");
});

// An agent's change to a field, and its press, leave the surface as a person's do.
const surface = { component: "kind-surface", label: "Generated answer", id: "surface" };
const field = (component: string, label: string) => ({ component, label, id: "surface" });
const cases = [
  {
    target: field("input", "Name"),
    action: "setValue",
    args: ["Ada"],
    pointer: (page: Page) => page.getByRole("textbox", { name: "Name" }).fill("Ada"),
  },
  {
    target: field("radio", "Seating"),
    action: "setValue",
    args: ["terrace"],
    pointer: (page: Page) => page.getByRole("radio", { name: "Terrace" }).click(),
  },
  {
    target: field("checkbox", "Text me a reminder"),
    action: "setChecked",
    args: [true],
    pointer: (page: Page) => page.getByRole("checkbox", { name: "Text me a reminder" }).click(),
  },
  {
    target: field("checkbox", "Extras"),
    action: "setValue",
    args: [["quiet"]],
    pointer: (page: Page) => page.getByRole("checkbox", { name: "Quiet corner" }).click(),
  },
  {
    target: field("slider", "Guests"),
    action: "setValue",
    args: [4],
    pointer: async (page: Page) => {
      await page.getByRole("slider", { name: "Guests" }).focus();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
    },
  },
  {
    target: surface,
    action: "press",
    args: ["Book"],
    before: (page: Page) => page.getByRole("textbox", { name: "Name" }).fill("Ada"),
    pointer: (page: Page) => book(page).click(),
  },
];

for (const item of cases) {
  test(`an agent's ${item.action} on ${item.target.label} matches a person's`, async ({ page }) => {
    await expectSameAsPerson(page, open("/?c=genui&case=action"), item);
  });
}

test("an agent's press reports its source, and needs the person while agentConfirm is on", async ({
  page,
}) => {
  await open("/?c=genui&case=action")(page);
  await page.getByRole("textbox", { name: "Name" }).fill("Ada");
  await expect(page.locator("[data-slot=kind-surface]")).toHaveAttribute("data-agent-confirm", /.+/);
  const result = await act(page, "kind-surface", "Generated answer", "press", ["Book"]);
  expect(result.error).toBeUndefined();
  expect((await host(page)).sources).toEqual(["book:agent"]);
});

test("choosing in a Select inside a Modal keeps the Modal open", async ({ page }) => {
  const cities = Array.from({ length: 9 }, (_, index) => ({
    label: `City ${index + 1}`,
    value: `c${index + 1}`,
  }));
  await page.addInitScript(
    (value) => Object.assign(window, { kindMessages: value }),
    [
      {
        version: "1.0",
        createSurface: {
          surfaceId: "s",
          catalogId: "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json",
          components: [
            { id: "root", component: "Modal", trigger: "open", content: "city" },
            { id: "open", component: "Button", child: "openText", action: { event: { name: "open" } } },
            { id: "openText", component: "Text", text: "Choose a city" },
            {
              id: "city",
              component: "ChoicePicker",
              label: "City",
              options: cities,
              value: { "@path": "/city" },
            },
          ],
          dataModel: { city: [] },
        },
      },
    ],
  );
  await page.goto("/?c=genui&case=messages");
  await page.getByRole("button", { name: "Choose a city" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox").click();
  await page.getByRole("option", { name: "City 3" }).click();
  await expect(dialog.getByRole("combobox")).toContainText("City 3");
  await expect(dialog).toBeVisible();
});
