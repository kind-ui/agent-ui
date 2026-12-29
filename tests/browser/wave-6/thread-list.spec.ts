import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { expectAgentActions } from "../agent-snapshot.js";

type Call = { name: string; id?: string; pinned?: boolean; reason?: string; source?: string };
type Deferred = { id: string; title?: string; source: string; resolve(): void; reject(): void };
type Fixture = {
  kindHost: { calls: Call[]; renames: Deferred[]; deletes: Deferred[]; route: boolean; permit: boolean };
  kindThreadList: {
    setThreads(update: (threads: { id: string }[]) => unknown[]): void;
    setStatus(status: string): void;
  };
  agent: { act(input: unknown): Promise<unknown> };
};

const load = async (page: Page, name = "all") => {
  await page.goto(`/?c=thread-list&case=${name}`);
  await expect(page.getByRole("grid", { name: "Chats" })).toBeVisible();
};
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const more = (page: Page, title: string) => page.getByRole("button", { name: `More actions for ${title}` });
const item = (page: Page, name: string) => page.getByRole("menuitem", { name });
const host = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindHost);
const act = (page: Page, action: string, args: unknown[]) =>
  page.evaluate(
    ([action, args]) => (window as unknown as Fixture).agent.act({ steps: [{ ref: "Chats", action, args }] }),
    [action, args] as const,
  );
// The running status mark spins for ever, and a sheet's drag runs on a scroll timeline, so neither counts.
const settled = (page: Page) =>
  page.waitForFunction(
    () =>
      !document.querySelector("[data-starting-style]") &&
      document
        .getAnimations()
        .every(
          (animation) =>
            !(animation.timeline instanceof DocumentTimeline) ||
            animation.effect?.getTiming().iterations === Number.POSITIVE_INFINITY ||
            animation.playState !== "running",
        ),
  );

test("groups read Pinned, the host's group, then dates, each under a row header", async ({ page }) => {
  await load(page);
  // Relative names are lower case where `Intl` writes them so, and CSS capitalizes them.
  await expect(page.getByRole("rowheader")).toHaveText([
    "Pinned",
    "Atlas",
    "today",
    "yesterday",
    "Previous 7 days",
  ]);
  await expect(page.getByRole("link")).toHaveText([
    "Release checklist",
    "Atlas roadmap",
    "Fix the login redirect",
    "Draft the launch post",
    "Why the build is slow",
    "Plan the offsite",
  ]);
  await expect(link(page, "Fix the login redirect Running")).toHaveAttribute("aria-current", "page");
  await expect(link(page, "Draft the launch post Unread")).toBeVisible();
});

test("each group toggle controls its virtualized row group", async ({ page }) => {
  await load(page);
  const toggle = page.getByRole("button", { name: "Pinned", exact: true });
  const id = await toggle.getAttribute("aria-controls");
  expect(id).toBeTruthy();
  const group = page.locator(`[id="${id}"]`);
  await expect(group).toHaveAttribute("role", "rowgroup");
  await expect(group.getByRole("link", { name: "Release checklist" })).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(group.getByRole("link", { name: "Release checklist" })).toHaveCount(0);
  await toggle.click();
  await expect(group.getByRole("link", { name: "Release checklist" })).toBeVisible();
});

test("virtualized group references stay valid as rows enter and leave view", async ({ page }) => {
  await load(page, "thousand");
  const viewport = page.locator('[data-slot="kind-thread-list-viewport"]');
  await expect(page.getByRole("link", { name: "Thread 1", exact: true })).toBeVisible();
  await viewport.evaluate((el) => {
    el.scrollTop = 5000;
  });
  await expect(page.getByRole("link", { name: "Thread 1", exact: true })).toHaveCount(0);
  const checkGroups = () =>
    page.locator('[data-slot="kind-thread-list-heading-toggle"]').evaluateAll((buttons) =>
      buttons.every((button) => {
        const id = button.getAttribute("aria-controls");
        const group = id ? button.ownerDocument.getElementById(id) : null;
        return group?.getAttribute("role") === "rowgroup";
      }),
    );
  await expect.poll(checkGroups).toBe(true);
  const groups = page.getByRole("rowgroup");
  await expect(groups.first().getByRole("row").first()).toBeVisible();
  await viewport.evaluate((el) => {
    el.scrollTop = 0;
  });
  await expect(page.getByRole("link", { name: "Thread 1", exact: true })).toBeVisible();
  await expect.poll(checkGroups).toBe(true);
});

test("each row ends in how long ago it changed, hidden from assistive technology, which More covers on hover", async ({
  page,
}) => {
  await load(page);
  const times = page.locator('[data-slot="kind-thread-list-time"]');
  await expect(times).toHaveText(["Nov 10", "5h", "1h", "4h", "20h", "4d"]);
  await expect(times.first()).toHaveAttribute("aria-hidden", "true");
  const row = page.locator('[data-slot="kind-thread-list-row"]').filter({ has: link(page, "Atlas roadmap") });
  await row.hover();
  await expect(row.locator('[data-slot="kind-thread-list-time"]')).toHaveCSS("opacity", "0");
  await expect(row.locator('[data-slot="kind-thread-list-more-cell"]')).toHaveCSS("opacity", "1");
});

test("a thread's icon and metadata update with its data", async ({ page }) => {
  await load(page);
  const row = page.locator('[data-slot="kind-thread-list-row"]').filter({ hasText: "Atlas roadmap" });
  await page.evaluate(() => {
    (window as unknown as Fixture).kindThreadList.setThreads((threads) =>
      threads.map((thread) =>
        thread.id === "t4" ? { ...thread, icon: "/project.svg", meta: ["Team", "Active"] } : thread,
      ),
    );
  });
  await expect(row.locator("img")).toHaveAttribute("src", "/project.svg");
  await expect(row.locator("[data-thread-list-meta]")).toHaveText(["Team", "Active"]);
  await expect(row.getByRole("link")).toHaveAccessibleName(/Atlas roadmap.*Team.*Active/);
  await page.evaluate(() => {
    (window as unknown as Fixture).kindThreadList.setThreads((threads) =>
      threads.map((thread) => (thread.id === "t4" ? { ...thread, icon: undefined, meta: ["Done"] } : thread)),
    );
  });
  await expect(row.locator("img")).toHaveCount(0);
  await expect(row.locator("[data-thread-list-meta]")).toHaveText(["Done"]);
});

test("web custom actions report the chosen thread and action", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.endsWith("-web"));
  await load(page);
  await page.evaluate(() => {
    const list = document.querySelector("kind-thread-list");
    if (!list) throw new Error("Missing thread list");
    list.rowActions = [{ id: "delete", label: "Export", icon: "/export.svg" }];
    list.canRowAction = true;
    list.addEventListener("threadrowaction", (event) => {
      list.dataset.action = JSON.stringify(event.detail);
    });
  });
  await more(page, "Atlas roadmap").click();
  const action = item(page, "Export");
  await expect(action.locator("img")).toHaveAttribute("src", "/export.svg");
  await action.click();
  await expect
    .poll(async () =>
      JSON.parse((await page.locator("kind-thread-list").getAttribute("data-action")) ?? "{}"),
    )
    .toMatchObject({ value: "delete", threadId: "t4", source: "mouse" });
});

test("custom actions render their icon and call back for the selected row", async ({ page }) => {
  await load(page, "custom");
  await more(page, "Atlas roadmap").click();
  const action = item(page, "Export");
  await expect(action.locator("img")).toHaveAttribute("src", "/export.svg");
  await action.click();
  await expect
    .poll(async () => (await host(page)).calls)
    .toContainEqual({
      name: "delete",
      id: "t4",
      source: "mouse",
    });
});

test("one Tab stop: arrows reach headings and More, the context menu key opens the same menu", async ({
  page,
}) => {
  await load(page);
  await page.getByRole("button", { name: "New chat" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Pinned" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(link(page, "Release checklist")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("button", { name: "Atlas", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(link(page, "Atlas roadmap")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(more(page, "Atlas roadmap")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(more(page, "Fix the login redirect")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(more(page, "Fix the login redirect")).not.toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(more(page, "Fix the login redirect")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  // What Shift+F10 and the context-menu key fire on the focused link, which Playwright's keys don't.
  await page.evaluate(() =>
    document.activeElement?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true })),
  );
  await expect(item(page, "Rename")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(link(page, "Fix the login redirect Running")).toBeFocused();
  await page.keyboard.press("w");
  await expect(link(page, "Why the build is slow")).toBeFocused();
});

test("group toggles hide rows and recover focus without navigating into them", async ({ page }) => {
  await load(page);
  const pinned = page.getByRole("button", { name: "Pinned" });
  await expect(pinned).toHaveAttribute("aria-expanded", "true");
  await link(page, "Release checklist").focus();
  await pinned.evaluate((button: HTMLButtonElement) => button.click());
  await expect(pinned).toHaveAttribute("aria-expanded", "false");
  await expect(link(page, "Release checklist")).toHaveCount(0);
  await expect(pinned).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("button", { name: "Atlas", exact: true })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(pinned).toHaveAttribute("aria-expanded", "true");
  await expect(link(page, "Release checklist")).toBeVisible();
  await more(page, "Release checklist").focus();
  await pinned.evaluate((button: HTMLButtonElement) => button.click());
  await expect(pinned).toBeFocused();
});

test("web controlled group changes wait for the owner and report the proposed keys", async ({
  page,
}, testInfo) => {
  test.skip(!testInfo.project.name.endsWith("-web"));
  await load(page);
  await page.evaluate(() => {
    const list = document.querySelector("kind-thread-list");
    if (!list) throw new Error("Missing thread list");
    list.collapsedGroups = [];
    list.addEventListener("collapsedgroupschange", (event) => {
      list.dataset.proposedGroups = JSON.stringify(event.detail.value);
    });
  });
  const pinned = page.getByRole("button", { name: "Pinned" });
  await pinned.click();
  await expect(page.locator("kind-thread-list")).toHaveAttribute("data-proposed-groups", '["pinned"]');
  await expect(pinned).toHaveAttribute("aria-expanded", "true");
  await page.evaluate(() => {
    const list = document.querySelector("kind-thread-list");
    if (!list) throw new Error("Missing thread list");
    list.collapsedGroups = ["pinned"];
  });
  await expect(pinned).toHaveAttribute("aria-expanded", "false");
  await expect(link(page, "Release checklist")).toHaveCount(0);
});

test("web retains uncontrolled collapsed groups when reconnected", async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.endsWith("-web"));
  await load(page);
  const pinned = page.getByRole("button", { name: "Pinned" });
  await pinned.click();
  await expect(pinned).toHaveAttribute("aria-expanded", "false");
  await page.evaluate(async () => {
    const list = document.querySelector("kind-thread-list");
    if (!list?.parentElement) throw new Error("Missing thread list");
    const parent = list.parentElement;
    list.remove();
    await Promise.resolve();
    parent.append(list);
  });
  await expect(pinned).toHaveAttribute("aria-expanded", "false");
});

test("Left reaches More under right-to-left", async ({ page }) => {
  await load(page);
  await page.evaluate(() => document.documentElement.setAttribute("dir", "rtl"));
  await link(page, "Release checklist").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(more(page, "Release checklist")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(link(page, "Release checklist")).toBeFocused();
});

test("a cancelled onSelect stays put, an uncancelled one follows the link", async ({ page }) => {
  await load(page);
  await page.evaluate(() => {
    (window as unknown as Fixture).kindHost.route = true;
  });
  await link(page, "Atlas roadmap").click();
  await expect(page).not.toHaveURL(/#t4$/);
  await page.evaluate(() => {
    (window as unknown as Fixture).kindHost.route = false;
  });
  await link(page, "Atlas roadmap").click();
  await expect(page).toHaveURL(/#t4$/);
  const select = { name: "select", id: "t4", reason: "item-press", source: "mouse" };
  expect((await host(page)).calls).toEqual([select, select]);
});

test("Rename saves on Enter and keeps the host's title while pending and after a rejection; Escape keeps it", async ({
  page,
}) => {
  await load(page);
  await more(page, "Atlas roadmap").click();
  await item(page, "Rename").click();
  const editor = page.getByRole("textbox", { name: "Rename Atlas roadmap" });
  await expect(editor).toBeFocused();
  await expect(editor).toHaveValue("Atlas roadmap");
  await editor.fill("Atlas plan");
  await page.keyboard.press("Escape");
  await expect(editor).toBeHidden();
  await expect(link(page, "Atlas roadmap")).toBeVisible();
  expect((await host(page)).renames).toEqual([]);

  await link(page, "Atlas roadmap").focus();
  await page.keyboard.press("F2");
  await editor.fill("Atlas plan");
  await page.keyboard.press("Enter");
  await expect(link(page, "Atlas roadmap")).toBeVisible();
  expect((await host(page)).renames).toMatchObject([{ id: "t4", title: "Atlas plan", source: "keyboard" }]);
  await expectAgentActions(page, "Chats", ["select", "newThread", "pin", "share", "delete"]);
  await page.evaluate(() => (window as unknown as Fixture).kindHost.renames[0]?.reject());
  await expectAgentActions(page, "Chats", ["select", "newThread", "rename", "pin", "share", "delete"]);
  await expect(link(page, "Atlas roadmap")).toBeVisible();
});

test("Delete asks first, and focus goes to the next row once the host removes it", async ({ page }) => {
  await load(page);
  await more(page, "Atlas roadmap").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("alertdialog", { name: "Delete chat?" });
  await expect(dialog).toContainText("Atlas roadmap");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(dialog.getByRole("button", { name: "Delete" })).toHaveAttribute("aria-disabled", "true");
  await page.evaluate(() => (window as unknown as Fixture).kindHost.deletes[0]?.reject());
  await expect(dialog).toContainText("Couldn't delete. Try again.");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await page.evaluate(() => {
    const { kindHost, kindThreadList } = window as unknown as Fixture;
    kindThreadList.setThreads((threads) => threads.filter((thread) => thread.id !== "t4"));
    kindHost.deletes[1]?.resolve();
  });
  await expect(dialog).toBeHidden();
  await expect(more(page, "Fix the login redirect")).toBeFocused();
});

test("an agent's delete opens the dialog, whose Delete needs a person", async ({ page }) => {
  await load(page);
  await expectAgentActions(page, "Chats", ["select", "newThread", "rename", "pin", "share", "delete"]);
  await act(page, "delete", ["t2"]);
  const dialog = page.getByRole("alertdialog", { name: "Delete chat?" });
  await expect(dialog).toContainText("Fix the login redirect");
  await expect(dialog.getByRole("button", { name: "Delete" })).toHaveAttribute("data-agent-confirm", /.+/);
  expect((await host(page)).deletes).toEqual([]);
});

test("agent actions report the agent and refuse unknown ids", async ({ page }) => {
  await load(page);
  await act(page, "pin", ["t5"]);
  await act(page, "share", ["t3"]);
  expect(JSON.stringify(await act(page, "pin", ["nope"]))).toContain("error");
  expect((await host(page)).calls).toEqual([
    { name: "pin", id: "t5", pinned: true, reason: "imperative", source: "agent" },
    { name: "share", id: "t3", reason: "imperative", source: "agent" },
  ]);
});

test("with confirmDelete off, Delete calls onDelete at once", async ({ page }) => {
  await load(page, "no-confirm");
  await more(page, "Atlas roadmap").click();
  await item(page, "Delete").click();
  await expect.poll(async () => (await host(page)).deletes.length).toBe(1);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expectAgentActions(page, "Chats", ["select", "newThread", "rename", "pin", "share"]);
});

test("an end reached while loading asks for more once loading stops", async ({ page }) => {
  await load(page, "thousand");
  await page.evaluate(() => (window as unknown as Fixture).kindThreadList.setStatus("loading"));
  await link(page, "Thread 1").focus();
  await page.keyboard.press("Control+End");
  await expect(more(page, "Thread 1000")).toBeFocused();
  const loads = async () => (await host(page)).calls.filter((call) => call.name === "loadMore");
  expect(await loads()).toEqual([]);
  await page.evaluate(() => (window as unknown as Fixture).kindThreadList.setStatus("idle"));
  await expect.poll(loads).toEqual([{ name: "loadMore", reason: "end-reached" }]);
});

test("the keys reach rows not yet rendered, and nearing the end asks for more once", async ({ page }) => {
  await load(page, "thousand");
  await link(page, "Thread 1").focus();
  await page.keyboard.press("Control+End");
  await expect(more(page, "Thread 1000")).toBeFocused();
  const loads = async () => (await host(page)).calls.filter((call) => call.name === "loadMore");
  await expect.poll(loads).toEqual([{ name: "loadMore", reason: "end-reached" }]);
  await page.keyboard.press("PageUp");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(":focus")).toHaveAttribute("data-slot", "kind-thread-list-link");
  await page.keyboard.press("Control+End");
  await expect(more(page, "Thread 1000")).toBeFocused();
  expect(await loads()).toHaveLength(1);
  await page.evaluate(() => (window as unknown as Fixture).kindThreadList.setStatus("error"));
  await page.getByRole("button", { name: "Retry" }).click();
  expect((await host(page)).calls.at(-1)).toEqual({ name: "loadMore", reason: "retry-press" });
});

test.describe("on a small touch screen", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("the row menu is a sheet", async ({ page }) => {
    await load(page);
    await more(page, "Atlas roadmap").tap();
    await expect(page.locator('[data-slot="menu-content"]')).toHaveAttribute("data-presentation", "sheet");
    await expect(item(page, "Rename")).toBeVisible();
  });
});

for (const scheme of ["light", "dark"] as const)
  test(`axe passes with the menu open and with the dialog open, ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await load(page);
    await page.addStyleTag({ content: "html { background: var(--kind-color-surface); }" });
    await more(page, "Atlas roadmap").click();
    await settled(page);
    expect((await new AxeBuilder({ page }).include("#root").analyze()).violations).toEqual([]);
    await item(page, "Delete").click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await settled(page);
    expect((await new AxeBuilder({ page }).include("#root").analyze()).violations).toEqual([]);
  });
