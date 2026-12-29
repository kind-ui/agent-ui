import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";
import { layerOf } from "../layer.js";

type Move = { id: string; index: number; order: string[]; reason: string };
type Fixture = {
  kindHost: {
    calls: { name: string; id?: string }[];
    archives: { id: string; resolve(): void; reject(): void }[];
    moves: Move[];
  };
  kindThreadList: { setThreads(update: (threads: Record<string, unknown>[]) => unknown[]): void };
  kindAnnounced: string[];
  agent: { act(input: unknown): Promise<unknown> };
};

const load = async (page: Page, name = "pinned") => {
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
  await page.goto(`/?c=thread-list&case=${name}`);
  await expect(page.getByRole("grid", { name: "Chats" })).toBeVisible();
  await expect(link(page, "Draft the launch post")).toBeVisible();
};

const link = (page: Page, name: string) => page.getByRole("link", { name: new RegExp(`^${name}`) });
const more = (page: Page, title: string) =>
  page.getByRole("button", { name: new RegExp(`^More actions for ${title}`) });
const toasts = (page: Page) => page.locator('[data-slot="toast"]');
const toastNamed = (page: Page, text: string) => toasts(page).filter({ hasText: text });
const host = <Key extends keyof Fixture["kindHost"]>(page: Page, key: Key) =>
  page.evaluate((name) => (window as unknown as Fixture).kindHost[name], key);
const announced = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindAnnounced);
// The threads in the order their rows sit.
const titles = (page: Page) =>
  page.locator('[data-slot="kind-thread-list-row"]').evaluateAll((rows) =>
    rows
      .map((row) => ({
        title: row.querySelector("[data-thread-list-title]")?.textContent?.split(" ")[0],
        top: (row as HTMLElement).offsetTop,
      }))
      .sort((a, b) => a.top - b.top)
      .map((row) => row.title),
  );
const change = (page: Page, id: string, values: Record<string, unknown>) =>
  page.evaluate(
    ([id, values]) =>
      (window as unknown as Fixture).kindThreadList.setThreads((threads) =>
        threads.map((thread) => (thread.id === id ? { ...thread, ...values } : thread)),
      ),
    [id, values] as const,
  );
const drag = async (page: Page, from: string, to: string) => {
  const a = await link(page, from).boundingBox();
  const b = await link(page, to).boundingBox();
  if (!a || !b) throw new Error("rows not laid out");
  await page.mouse.move(a.x + 40, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + 40, b.y + 4, { steps: 8 });
  await page.mouse.up();
};

test("Space picks a pinned thread up, arrows move it, and the host gets the new order", async ({ page }) => {
  await load(page);
  await expect(link(page, "Design review notes")).toHaveAccessibleDescription(/Press Space to move/);
  await expect(link(page, "Draft the launch post")).not.toHaveAttribute("aria-describedby");

  await link(page, "Design review notes").focus();
  await page.keyboard.press(" ");
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => titles(page)).toEqual(["Design", "Release", "Incident", "Fix", "Draft"]);
  await page.keyboard.press(" ");

  await expect
    .poll(() => host(page, "moves"))
    .toEqual([
      expect.objectContaining({ id: "p2", index: 0, order: ["p2", "p1", "p3"], reason: "move-key" }),
    ]);
  await expect(link(page, "Design review notes")).toBeFocused();
  await expect.poll(() => titles(page)).toEqual(["Design", "Release", "Incident", "Fix", "Draft"]);

  // Escape puts it back, and a row that isn't pinned doesn't move.
  await page.keyboard.press(" ");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect.poll(() => titles(page)).toEqual(["Design", "Release", "Incident", "Fix", "Draft"]);
  await link(page, "Draft the launch post").focus();
  await page.keyboard.press(" ");
  await page.keyboard.press("ArrowUp");
  await expect(link(page, "Fix the login redirect")).toBeFocused();
  expect(await host(page, "moves")).toHaveLength(1);
});

test("focus follows a thread when it moves between groups", async ({ page }) => {
  await load(page);
  const thread = link(page, "Draft the launch post");
  await thread.focus();
  await change(page, "t3", { pinned: true });
  await expect(thread).toBeFocused();
  const actions = more(page, "Draft the launch post");
  await actions.focus();
  await change(page, "t3", { pinned: false });
  await expect(actions).toBeFocused();
});

test("dragging a pinned row moves it without opening it", async ({ page }) => {
  await load(page);
  await drag(page, "Incident follow-up", "Release checklist");
  await expect
    .poll(() => host(page, "moves"))
    .toEqual([expect.objectContaining({ id: "p3", order: ["p3", "p1", "p2"], reason: "drag" })]);
  await expect.poll(() => titles(page)).toEqual(["Incident", "Release", "Design", "Fix", "Draft"]);
  expect((await host(page, "calls")).filter((call) => call.name === "select")).toEqual([]);
});

test("the row menu offers Move up and Move down where a pinned thread can go", async ({ page }) => {
  await load(page);
  await more(page, "Release checklist").click({ force: true });
  await expect(page.getByRole("menuitem")).toHaveText(["Rename", "Unpin", "Move down", "Archive"]);
  await page.keyboard.press("Escape");
  await more(page, "Incident follow-up").click({ force: true });
  await page.getByRole("menuitem", { name: "Move up" }).click();
  await expect.poll(() => titles(page)).toEqual(["Release", "Incident", "Design", "Fix", "Draft"]);
  await expect.poll(() => host(page, "moves")).toEqual([expect.objectContaining({ reason: "item-press" })]);
  await more(page, "Draft the launch post").click({ force: true });
  await expect(page.getByRole("menuitem")).toHaveText(["Rename", "Pin", "Archive"]);
});

test("an agent can reorder pinned threads", async ({ page }) => {
  await load(page);
  await expectAgentActions(page, "Chats", ["archive", "pin", "rename", "reorder", "select"]);
  await page.evaluate(() =>
    (window as unknown as Fixture).agent.act({
      steps: [{ ref: "Chats", action: "reorder", args: ["p3", 0] }],
    }),
  );
  await expect.poll(() => titles(page)).toEqual(["Incident", "Release", "Design", "Fix", "Draft"]);
});

test("Archive offers Undo, which waits for the archive before unarchiving", async ({ page }) => {
  await load(page);
  await more(page, "Draft the launch post").click({ force: true });
  await page.getByRole("menuitem", { name: "Archive" }).click();
  const toast = toastNamed(page, "Draft the launch post archived");
  await expect(toast).toBeVisible();
  await expect.poll(() => titles(page)).toEqual(["Release", "Design", "Incident", "Fix"]);

  const undo = toast.getByRole("button", { name: "Undo" });
  await undo.click();
  await expect(undo).toHaveAttribute("data-pending", "");
  await page.evaluate(() => (window as unknown as Fixture).kindHost.archives[0]?.resolve());
  await expect.poll(() => titles(page)).toEqual(["Release", "Design", "Incident", "Fix", "Draft"]);
  await expect(toast).toHaveCount(0);
});

test("a rejected archive brings the thread back and takes the Undo toast away", async ({ page }) => {
  await load(page);
  await more(page, "Draft the launch post").click({ force: true });
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(toastNamed(page, "archived")).toBeVisible();
  await page.evaluate(() => (window as unknown as Fixture).kindHost.archives[0]?.reject());
  await expect(toastNamed(page, "archived")).toHaveCount(0);
  await expect.poll(() => titles(page)).toEqual(["Release", "Design", "Incident", "Fix", "Draft"]);
  await expect.poll(() => announced(page)).toContain("Draft the launch post was restored");
});

test("a background thread raises a toast with Open, which opening it or running again takes away", async ({
  page,
}) => {
  await load(page);
  // The open thread's changes are on screen already.
  await change(page, "t3", { status: "running" });
  await change(page, "t3", { status: "complete" });
  await change(page, "p2", { status: "running" });
  await change(page, "p2", { status: "complete" });
  await expect(toastNamed(page, "Design review notes finished")).toBeVisible();
  await expect(toastNamed(page, "Draft the launch post")).toHaveCount(0);

  await change(page, "t2", { status: "awaiting-approval", summary: "Run `npm publish`?" });
  const waiting = toastNamed(page, "Fix the login redirect needs approval");
  await expect(waiting).toContainText("Run npm publish?");
  await waiting
    .getByRole("button", { name: "Open" })
    .or(waiting.getByRole("link", { name: "Open" }))
    .click();
  await expect(waiting).toHaveCount(0);
  await expect(link(page, "Fix the login redirect")).toHaveAttribute("aria-current", "page");

  const asking = toastNamed(page, "Incident follow-up needs input");
  await change(page, "p3", { status: "awaiting-input" });
  await expect(asking).toBeVisible();
  await change(page, "p3", { status: "running" });
  await expect(asking).toHaveCount(0);
  await change(page, "p3", { status: "awaiting-input" });
  await expect(asking).toBeVisible();
  await change(page, "p3", { archived: true });
  await expect(asking).toHaveCount(0);
});

test("without a toaster, background changes are announced once, joined, and the first status is silent", async ({
  page,
}) => {
  await load(page, "background");
  await change(page, "p3", { status: "complete" });
  await page.evaluate(() =>
    (window as unknown as Fixture).kindThreadList.setThreads((threads) =>
      threads.map((thread) =>
        thread.id === "t2"
          ? { ...thread, status: "awaiting-input" }
          : thread.id === "p1"
            ? { ...thread, status: "error" }
            : thread,
      ),
    ),
  );
  await expect
    .poll(() => announced(page))
    .toContain(
      "Release checklist for the billing export service rewrite failed. Fix the login redirect needs input",
    );
  await expect(toasts(page)).toHaveCount(0);
  expect(await announced(page)).not.toContain("Incident follow-up finished");
});

test("hovering or focusing a link shows its preview beside the list, clear of More", async ({ page }) => {
  await load(page);
  const card = page.locator('[data-slot="kind-thread-list-preview"]');
  await link(page, "Release checklist").hover();
  await expect(card).toContainText("Release checklist for the billing export service rewrite");
  await expect(card).toContainText("Tag the build once CI is green");
  const list = await page.locator('[data-slot="kind-thread-list"]').boundingBox();
  await expect
    .poll(async () => (await card.boundingBox())?.x ?? 0)
    .toBeGreaterThan((list?.x ?? 0) + (list?.width ?? 0));
  await more(page, "Release checklist").click();
  await expect(page.getByRole("menu")).toBeVisible();
  await expect(card).toBeHidden();
  await page.keyboard.press("Escape");

  await link(page, "Design review notes").focus();
  await page.keyboard.press("ArrowDown");
  await expect(card).toContainText("Incident follow-up");
});

test("an open row menu or a rename blocks the preview", async ({ page }) => {
  await page.clock.install();
  await load(page);
  const card = page.locator('[data-slot="kind-thread-list-preview"]');
  // Rests on a link well past the Hover Card's opening delay.
  const rest = async (name: string) => {
    await page.mouse.move(0, 0);
    await page.clock.runFor(2000);
    await link(page, name).hover({ position: { x: 8, y: 8 } });
    await page.clock.runFor(2000);
  };
  await rest("Design review notes");
  await expect(card).toBeVisible();

  await more(page, "Incident follow-up").click({ force: true });
  await expect(page.getByRole("menu")).toBeVisible();
  await rest("Design review notes");
  await expect(card).toBeHidden();

  await page.getByRole("menuitem", { name: "Rename" }).click();
  await expect(page.getByRole("textbox")).toBeFocused();
  await rest("Design review notes");
  await expect(card).toBeHidden();

  await page.keyboard.press("Escape");
  await rest("Design review notes");
  await expect(card).toBeVisible();
});

test("with the preview, a pinned row keeps its layout", async ({ page }) => {
  await load(page);
  await expect(link(page, "Release checklist")).toHaveCSS("padding-left", "10px");
  await expect(link(page, "Release checklist")).toHaveCSS("display", "flex");
});

test("hydrating a server-rendered list keeps its links, so focus stays", async ({ page }, testInfo) => {
  const layer = layerOf(testInfo);
  test.skip(layer === "web", "Web Components don't hydrate");
  if (layer === "react") {
    await page.goto("/?c=thread-list&case=hydrate");
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { kindHydration?: unknown }).kindHydration))
      .toEqual({ kept: true, errors: [] });
    return;
  }
  // The others hydrate the server's page: no link may be taken out as they do.
  await page.addInitScript(() => {
    const removed: string[] = [];
    Object.assign(window, { kindRemovedLinks: removed });
    new MutationObserver((mutations) => {
      for (const node of mutations.flatMap(({ removedNodes }) => [...removedNodes]))
        if (node instanceof Element)
          for (const link of [node, ...node.querySelectorAll("a")])
            if (link.matches("a[href]")) removed.push(link.getAttribute("href") ?? "");
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto("/?c=thread-list&case=pinned&ssr");
  // Hydrated once the preview opens for a hovered link.
  await link(page, "Release checklist").hover();
  await expect(page.locator('[data-slot="kind-thread-list-preview"]')).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { kindRemovedLinks: string[] }).kindRemovedLinks),
  ).toEqual([]);
});
