import AxeBuilder from "@axe-core/playwright";
import type { AttachmentItem, ComposerController } from "@kind-ui/agent-ui/core";
import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  longCategoryLabel,
  longCommandDescription,
} from "../../../packages/agent-ui/tests/fixtures/shared/composer.js";
import { expectAgentActions } from "../agent-snapshot.js";
import { isWebElements, layerOf } from "../layer.js";
import { addBack, travel, watchExit } from "../leaving.js";

type Draft = { text: string; attachments: { name: string; error?: string }[] };
type Fixture = {
  kindComposer: { submissions: { draft: Draft; resolve(): void; reject(): void }[]; stops: number[] };
  blockEnter?: boolean;
  unmountComposer(): void;
  composerEditor: ComposerController;
  setHostItems(items: AttachmentItem[]): void;
  acceptSkillDraft?(): void;
  agent: { act(input: unknown): Promise<{ ok: boolean; error?: string }> };
};

const open = async (page: Page, query = "case=full") => {
  await page.goto(`/?c=composer&${query}`);
  const editor = page.getByRole("textbox", { name: "Prompt" });
  await expect(editor).toBeVisible();
  return editor;
};
const stops = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindComposer.stops);
const settled = (page: Page) => page.waitForFunction(() => document.getAnimations().length === 0);
const drafts = (page: Page) =>
  page.evaluate(() => (window as unknown as Fixture).kindComposer.submissions.map(({ draft }) => draft.text));
const settle = (page: Page, outcome: "resolve" | "reject") =>
  page.evaluate((how) => (window as unknown as Fixture).kindComposer.submissions.at(-1)?.[how](), outcome);
const form = (page: Page) => page.getByRole("form", { name: "Message" });

async function attach(
  target: Locator,
  files: { name: string; size: number; type: string }[],
  as: "drop" | "paste",
) {
  await target.evaluate(
    (el, { files, as }) => {
      const data = new DataTransfer();
      for (const { name, size, type } of files) data.items.add(new File(["x".repeat(size)], name, { type }));
      const event =
        as === "drop"
          ? new DragEvent("drop", { dataTransfer: data, bubbles: true, cancelable: true })
          : new ClipboardEvent("paste", { bubbles: true, cancelable: true });
      // Firefox gives a constructed ClipboardEvent an empty copy of `clipboardData`, so the files go on it here.
      if (as === "paste") Object.defineProperty(event, "clipboardData", { value: data });
      el.dispatchEvent(event);
    },
    { files, as },
  );
}

test("a double click on Send submits once, and focus stays in the editor", async ({ page }) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("hello");
  await page.getByRole("button", { name: "Send" }).dblclick();
  await expect(form(page)).toHaveAttribute("data-pending", "");
  expect(await drafts(page)).toEqual(["hello"]);
  await expect(editor).toBeFocused();
});

test("typing while pending survives a resolve; a reject keeps the draft", async ({ page }) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("first");
  await page.keyboard.press("Enter");
  await page.keyboard.type(" and more");
  await settle(page, "resolve");
  await expect(form(page)).not.toHaveAttribute("data-pending", "");
  await expect(editor).toHaveText("first and more");
  await page.keyboard.press("Enter");
  await settle(page, "reject");
  await expect(form(page)).not.toHaveAttribute("data-pending", "");
  await expect(editor).toHaveText("first and more");
  await expect(editor).toBeFocused();
});

test("Enter on whitespace doesn't submit, and Shift+Enter starts a new line", async ({ page }) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("   ");
  await page.keyboard.press("Enter");
  await page.keyboard.type("a");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("b");
  expect(await drafts(page)).toEqual([]);
  await expect(editor).toHaveText(/a\nb/);
});

test("with submitOn mod-enter, Enter starts a new line and Ctrl/Meta+Enter submits", async ({ page }) => {
  const editor = await open(page, "case=mod-enter");
  await editor.click();
  await page.keyboard.type("a");
  await page.keyboard.press("Enter");
  await page.keyboard.type("b");
  expect(await drafts(page)).toEqual([]);
  await page.keyboard.press("ControlOrMeta+Enter");
  expect(await drafts(page)).toEqual(["a\nb"]);
});

test("Enter while an input method composes, or that a keydown listener cancels, doesn't submit", async ({
  page,
}) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("にほん");
  await editor.evaluate((el) =>
    el.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        isComposing: true,
        keyCode: 229,
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  await page.evaluate(() => Object.assign(window, { blockEnter: true }));
  await page.keyboard.press("Enter");
  expect(await drafts(page)).toEqual([]);
});

test("unmounting while pending, then resolving, raises no error", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("bye");
  await page.keyboard.press("Enter");
  await page.evaluate(() => (window as unknown as Fixture).unmountComposer());
  await settle(page, "resolve");
  await expect(form(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("@ and / open the Trigger Menu; choosing inserts a token, Escape closes it", async ({ page }) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("Ask @gra");
  await expect(page.getByRole("listbox")).toBeVisible();
  await page.getByRole("option", { name: /Grace Hopper/ }).click();
  await expect(editor.locator('[data-slot="token-input-token"]')).toHaveText("Grace Hopper");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("/");
  await expect(page.getByRole("option", { name: /summarize/ })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
});

test("long slash commands fit the popup and scroll with the active option", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 640 });
  const editor = await open(page, "case=full&long-commands");
  await editor.click();
  await page.keyboard.type("/");
  const popup = page.locator('[data-slot="trigger-menu-content"]');
  const list = popup.getByRole("listbox");
  const options = popup.getByRole("option");
  await expect(options).toHaveCount(60);
  await expect
    .poll(() =>
      popup.evaluate((element) => {
        const { width, height, top, bottom, left, right } = element.getBoundingClientRect();
        return (
          width <= 512 &&
          height <= 288 &&
          top >= 0 &&
          bottom <= innerHeight &&
          left >= 0 &&
          right <= innerWidth
        );
      }),
    )
    .toBe(true);
  expect(
    await options.evaluateAll((rows) =>
      rows.every((row) => {
        const description = row.querySelector("[data-description]");
        return (
          row.getBoundingClientRect().height <= 36 &&
          description &&
          description.clientWidth > 0 &&
          description.scrollWidth > description.clientWidth &&
          getComputedStyle(description).textOverflow === "ellipsis"
        );
      }),
    ),
  ).toBe(true);
  await expect(options.first()).toHaveAccessibleName("command-1");
  await expect(options.first()).toHaveAccessibleDescription(longCommandDescription);
  const last = options.last();
  await expect(last).not.toBeInViewport();
  for (let index = 0; index < 59; index++) await editor.press("ArrowDown");
  const id = await last.getAttribute("id");
  expect(id).toBeTruthy();
  await expect(editor).toHaveAttribute("aria-activedescendant", id ?? "");
  await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect(last).toBeInViewport({ ratio: 1 });
});

test("a narrow trigger menu honors custom caps and keeps the category chevron visible", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 360 });
  const editor = await open(page, "case=full&long-commands");
  await page.addStyleTag({
    content:
      ":root { --kind-composer-trigger-menu-max-width: 8rem; --kind-composer-trigger-menu-max-height: 7rem; }",
  });
  const popup = page.locator('[data-slot="trigger-menu-content"]');
  await editor.click();
  await page.keyboard.type("/");
  await expect(popup.getByRole("option")).toHaveCount(60);
  await expect
    .poll(() =>
      popup.evaluate((element) => {
        const { width, height, left, right, top, bottom } = element.getBoundingClientRect();
        return (
          width <= 128 &&
          height <= 112 &&
          left >= 0 &&
          right <= innerWidth &&
          top >= 0 &&
          bottom <= innerHeight
        );
      }),
    )
    .toBe(true);
  await editor.press("Escape");
  await editor.press("Backspace");
  await page.keyboard.type("@");
  const option = popup.getByRole("option", { name: longCategoryLabel });
  await expect(option).toBeVisible();
  expect(
    await option.evaluate((element) => {
      const label = element.querySelector("[data-composer-trigger-label]");
      const chevron = element.querySelector("[data-composer-category]")?.getBoundingClientRect();
      return (
        label &&
        label.scrollWidth > label.clientWidth &&
        chevron &&
        chevron.right <= element.getBoundingClientRect().right
      );
    }),
  ).toBe(true);
  await option.click();
  await expect(popup.getByRole("option", { name: "README.md" })).toBeVisible();
  await popup.locator('[data-slot="kind-composer-trigger-back"]').click();
  await expect(option).toBeVisible();
});

test("a host-authored Web trigger row keeps its label and description", async ({ page }, testInfo) => {
  test.skip(!isWebElements(testInfo), "Web Components markup");
  const editor = await open(page);
  const list = page.locator("ui-trigger-menu-list");
  await list.evaluate((element) => {
    element.insertAdjacentHTML(
      "beforeend",
      '<ui-trigger-menu-item value="summarize" aria-label="Custom summary" title="Custom help">My summary</ui-trigger-menu-item>',
    );
  });
  await editor.click();
  await page.keyboard.type("/");
  const option = list.getByRole("option", { name: "Custom summary" });
  await expect(option).toHaveText("My summary");
  await expect(option).toHaveAccessibleDescription("Custom help");
});

test("a portaled trigger menu reads its caps from the portal container", async ({ page }, testInfo) => {
  test.skip(layerOf(testInfo) !== "react", "React portal fixture");
  const editor = await open(page, "case=full&long-commands&trigger-portal");
  await page.addStyleTag({
    content:
      "[data-trigger-portal] { --kind-composer-trigger-menu-max-width: 12rem; --kind-composer-trigger-menu-max-height: 8rem; }",
  });
  await editor.click();
  await page.keyboard.type("/");
  const popup = page.locator('[data-trigger-portal] [data-slot="trigger-menu-content"]');
  await expect(popup.getByRole("option")).toHaveCount(60);
  await expect
    .poll(() =>
      popup.evaluate((element) => {
        const { width, height } = element.getBoundingClientRect();
        return width <= 192 && height <= 128;
      }),
    )
    .toBe(true);
});

const token = (editor: Locator) => editor.locator('[data-slot="token-input-token"]');
const loads = (page: Page, how: "resolve" | "reject") =>
  page.evaluate((how) => {
    const all = (
      window as unknown as { kindMentionLoads: { query: string; resolve(): void; reject(): void }[] }
    ).kindMentionLoads;
    all.at(-1)?.[how]();
    return all.map(({ query }) => query);
  }, how);

test("@ lists mentions under their groups; a category lists its own, and Backspace or Back goes back", async ({
  page,
}) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("@");
  await expect(page.getByRole("group", { name: "People" }).getByRole("option")).toHaveCount(3);
  await page
    .getByRole("group", { name: "Context" })
    .getByRole("option", { name: "Files", exact: true })
    .click();
  await expect(page.locator('[data-slot="kind-composer-trigger-heading"]')).toHaveText("Files");
  await expect(page.getByRole("option")).toHaveText(["src/app.ts", "README.md"]);
  await page.keyboard.press("Backspace");
  await expect(page.locator('[data-slot="kind-composer-trigger-heading"]')).toBeHidden();
  await expect(page.getByRole("option")).toHaveText(["Files", "Files changed"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.locator('[data-slot="kind-composer-trigger-heading"]')).toHaveText("Files changed");
  await expect(page.getByRole("option")).toHaveText(["CHANGELOG.md"]);
  await page.locator('[data-slot="kind-composer-trigger-back"]').click();
  await expect(page.getByRole("option", { name: /Ada Lovelace/ })).toBeVisible();
  await expect(editor).toBeFocused();

  await page.getByRole("option", { name: "Files", exact: true }).click();
  await page.keyboard.type("READ");
  await expect(page.getByRole("option")).toHaveText(["README.md"]);
  await page.keyboard.press("Enter");
  await expect(token(editor)).toHaveText("README.md");
  await expect(editor).not.toContainText("Files");
});

test("a host trigger calls its handler mid-prompt without inserting a token", async ({ page }, testInfo) => {
  test.skip(!["react", "web"].includes(layerOf(testInfo)));
  const editor = await open(page, "case=full&skill-trigger");
  await editor.click();
  await page.keyboard.type("Please use $for");
  await expect(page.getByRole("option", { name: "Format skill" })).toHaveText("Format skill (custom row)");
  await page.keyboard.press("Enter");
  await expect.poll(() => page.evaluate(() => Reflect.get(window, "pickedSkill"))).toBe("format");
  await expect(editor).toHaveText("Please use $for");
});

for (const key of ["Enter", "Tab"]) {
  test(`a host trigger's submit choice inserts on ${key}${key === "Enter" ? " and sends" : ""}`, async ({
    page,
  }, testInfo) => {
    test.skip(!["react", "web"].includes(layerOf(testInfo)));
    const editor = await open(page, "case=full&skill-trigger&submit-skill");
    await editor.click();
    await page.keyboard.type("Please use $for");
    await expect(page.getByRole("option", { name: "Format skill" })).toBeVisible();
    await page.keyboard.press(key);
    await expect(token(editor)).toHaveText("Skill: Format skill");
    await expect
      .poll(() => drafts(page))
      .toEqual(key === "Enter" ? [expect.stringContaining("Format skill")] : []);
  });
}

test("a host trigger sends only after the controlled owner accepts the inserted draft", async ({
  page,
}, testInfo) => {
  test.skip(layerOf(testInfo) !== "react");
  const editor = await open(page, "case=full&skill-trigger&submit-skill&controlled&defer-skill");
  await editor.click();
  await page.keyboard.type("Please use $for");
  await expect(page.getByRole("option", { name: "Format skill" })).toBeVisible();
  await page.keyboard.press("Enter");
  expect(await drafts(page)).toEqual([]);
  await page.evaluate(() => (window as unknown as Fixture).acceptSkillDraft?.());
  await expect.poll(() => drafts(page)).toEqual([expect.stringContaining("Format skill")]);
});

test("a host trigger respects cancellation of the form submit", async ({ page }, testInfo) => {
  test.skip(!["react", "web"].includes(layerOf(testInfo)));
  const editor = await open(page, "case=full&skill-trigger&submit-skill");
  await form(page).evaluate((el) => {
    el.addEventListener(
      "submit",
      (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        el.setAttribute("data-cancelled-submit", "");
      },
      { capture: true, once: true },
    );
  });
  await editor.click();
  await page.keyboard.type("Please use $for");
  await expect(page.getByRole("option", { name: "Format skill" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(form(page)).toHaveAttribute("data-cancelled-submit", "");
  expect(await drafts(page)).toEqual([]);
});

test("a host trigger does not submit a replacement supplied by an itemselect listener", async ({
  page,
}, testInfo) => {
  test.skip(layerOf(testInfo) !== "web");
  const editor = await open(page, "case=full&skill-trigger&submit-skill");
  await page.locator("ui-trigger-menu").evaluate((menu) => {
    menu.addEventListener(
      "itemselect",
      (event) => {
        event.preventDefault();
        (event as CustomEvent<{ insert(text: string): void }>).detail.insert("alternative plain text");
      },
      { once: true },
    );
  });
  await editor.click();
  await page.keyboard.type("Please use $for");
  await expect(page.getByRole("option", { name: "Format skill" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(editor).toHaveText("Please use alternative plain text");
  expect(await drafts(page)).toEqual([]);
});

test("a mention query carries into the category and filters even a child sharing its id", async ({
  page,
}) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("@READ");
  const files = page.getByRole("option", { name: "Files", exact: true });
  await expect(files).toBeVisible();
  await files.click();
  await expect(page.getByRole("option")).toHaveText(["README.md"]);
  await page.keyboard.press("Enter");
  await expect(token(editor)).toHaveText("README.md");
});

test("host editor commands edit at the selection, move the caret and append literal text", async ({
  page,
}) => {
  const editor = await open(page);
  await editor.fill("axc");
  await page.evaluate(() => (window as unknown as Fixture).composerEditor.focusEditor(1));
  await editor.press("Shift+ArrowRight");
  const selection = () => page.evaluate(() => (window as unknown as Fixture).composerEditor.getSelection());
  await expect.poll(selection).toEqual({
    start: 1,
    end: 2,
  });
  await page.evaluate(() => {
    const api = (window as unknown as Fixture).composerEditor;
    api.insertText("b");
    api.insertText("!", "end");
  });
  await expect(editor).toHaveText("abc!");
  await expect(editor).toBeFocused();
  expect(await selection()).toEqual({
    start: 4,
    end: 4,
  });
});

test("reads a DOM selection in Token Input before the editor has focused", async ({ page }) => {
  const editor = await open(page);
  const result = await editor.evaluate((el) => {
    el.setAttribute("contenteditable", "false");
    const text = document.createTextNode("abc");
    el.replaceChildren(text);
    const range = document.createRange();
    range.setStart(text, 1);
    range.setEnd(text, 2);
    document.getSelection()?.removeAllRanges();
    document.getSelection()?.addRange(range);
    const { composerEditor } = window as unknown as Fixture;
    return { range: composerEditor.getSelection(), focused: document.activeElement === el };
  });
  expect(result).toEqual({ range: { start: 1, end: 2 }, focused: false });
});

test("host textarea sends and stops, with a full-width host row and wrapped controls", async ({
  page,
}, info) => {
  test.skip(layerOf(info) !== "react", "Host textarea fixture uses React");
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning" && message.text().startsWith("Composer: place"))
      warnings.push(message.text());
  });
  const editor = await open(page, "case=host-editor");
  const host = page.locator("[data-host-row]");
  const areas = await host.evaluate(
    (el) => getComputedStyle(el.closest('[data-slot="file-input-dropzone"]') ?? el).gridTemplateAreas,
  );
  expect(areas).toContain('"host host host"');
  const rowBox = await host.boundingBox();
  const editorBox = await editor.boundingBox();
  const gridBox = await editor.locator("..").boundingBox();
  if (!rowBox || !editorBox || !gridBox) throw new Error("Composer grid did not render");
  expect(rowBox.y).toBeGreaterThanOrEqual(editorBox.y + editorBox.height);
  expect(rowBox.width).toBeCloseTo(gridBox.width, -1);
  await expect(page.getByRole("button", { name: "Scope" })).toBeVisible();
  await page.getByRole("button", { name: "More controls" }).click();
  await expect(page.getByRole("button", { name: "Prompt settings" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Scope" }).evaluate((button) => {
    button.setAttribute("hidden", "");
  });
  await expect(page.getByRole("button", { name: "More controls" })).toBeVisible();
  await editor.click();
  await page.keyboard.type("Review @retr");
  await expect(page.getByRole("option", { name: "retry.ts" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(editor).toHaveValue("Review retry.ts");
  expect(await drafts(page)).toEqual([]);
  await editor.press("Enter");
  expect(await drafts(page)).toEqual(["Review retry.ts"]);
  await page.getByRole("button", { name: "Stop generating" }).click();
  expect(await stops(page)).toHaveLength(1);
  expect(warnings).toEqual([]);
});

test("a host trigger submits even when the adapter reports only the changed prefix", async ({
  page,
}, info) => {
  test.skip(layerOf(info) !== "react", "Host textarea fixture uses React");
  const editor = await open(page, "case=host-editor");
  await editor.pressSequentially("$format");
  await expect(page.getByRole("option", { name: "format" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect.poll(() => drafts(page)).toEqual(["format"]);
});

test("a host slash command can send through the form without an adapter submit hook", async ({
  page,
}, info) => {
  test.skip(layerOf(info) !== "react", "Host textarea fixture uses React");
  const editor = await open(page, "case=host-editor");
  await editor.pressSequentially("/stat");
  await expect(page.getByRole("option", { name: "status" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect.poll(() => drafts(page)).toEqual(["/status "]);
});

test("host attachments block during upload, retry through the host and send alone", async ({
  page,
}, info) => {
  const editor = await open(page);
  const send = page.getByRole("button", { name: "Send", exact: true });
  const set = (item: AttachmentItem) =>
    page.evaluate((item) => (window as unknown as Fixture).setHostItems([item]), item);
  const file = { id: "host-file", name: "report.pdf" };
  await set({ ...file, error: "upload" });
  await expect(send).toBeDisabled();
  const item = page.getByRole("listitem").filter({ hasText: file.name });
  await item.locator('[data-slot="kind-attachments-retry"]').click();
  await expect(item).toContainText("Uploading 0%");
  await set({ ...file, progress: 55 });
  await expect(item).toContainText("Uploading 55%");
  await expect(send).toBeDisabled();
  await set(file);
  await expect(send).toBeEnabled();
  if (isWebElements(info)) {
    await page.evaluate((item) => {
      const part = document.querySelector("kind-composer-attachments");
      const composer = document.querySelector("kind-composer");
      if (!part || !composer) throw new Error("Missing Composer fixture");
      part.items = [{ ...item, progress: 75 }];
      composer.api.submit();
      part.items = [item];
    }, file);
    expect(await drafts(page)).toEqual([]);
  }
  await editor.press("Enter");
  expect(await drafts(page)).toEqual([""]);
  await settle(page, "resolve");
  await expect(item).toBeVisible();
  await set({ ...file, removable: false });
  await expect(item).not.toHaveAttribute("aria-keyshortcuts", /Delete/);
  await item.focus();
  await item.press("Delete");
  await expect(item).toBeVisible();
  await set(file);
  await expect(item).toHaveAttribute("aria-keyshortcuts", "Delete");
  await item.focus();
  await item.press("Delete");
  await expect(item).toHaveCount(0);
  await expect(send).toBeDisabled();
});

test("custom Send and Stop content replaces the glyph and unplaced children warn in development", async ({
  page,
}) => {
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning" && message.text().startsWith("Composer: place"))
      warnings.push(message.text());
  });
  const editor = await open(page, "case=full&stop&custom");
  const glyph = (button: Locator) => button.evaluate((el) => getComputedStyle(el, "::before").content);
  const send = page.getByRole("button", { name: "Send", exact: true });
  await expect(send).toHaveText("Send prompt");
  expect(await glyph(send)).toBe("none");
  await editor.fill("Send this");
  await send.click();
  const stop = page.getByRole("button", { name: "Stop generating", exact: true });
  await expect(stop).toHaveText("Stop reply");
  expect(await glyph(stop)).toBe("none");
  await expect.poll(() => warnings.length).toBe(1);
});

test("custom Send keeps its pending indicator when there is no Stop", async ({ page }) => {
  const editor = await open(page, "case=full&custom");
  const send = page.getByRole("button", { name: "Send", exact: true });
  await editor.fill("Send this");
  await send.click();
  await expect(send).toBeDisabled();
  await expect(send).toHaveText("Send prompt");
  await expect.poll(() => send.evaluate((el) => getComputedStyle(el, "::before").content)).not.toBe("none");
});

test("whitespace alone keeps the default Send icon", async ({ page }, info) => {
  test.skip(!isWebElements(info), "uses a formatted HTML button");
  await open(page);
  const send = page.getByRole("button", { name: "Send", exact: true });
  await send.evaluate((el) => {
    el.textContent = "\n  ";
  });
  await expect.poll(() => send.evaluate((el) => getComputedStyle(el, "::before").content)).not.toBe("none");
});

test("a category that loads says so, then lists what came back, or No matches", async ({ page }) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("@");
  await page.getByRole("option", { name: "Threads" }).click();
  const list = page.getByRole("listbox");
  await expect(list).toHaveAttribute("aria-busy", "true");
  expect(await list.evaluate((el) => getComputedStyle(el, "::before").content)).toBe('"Loading"');
  await expect.poll(() => loads(page, "resolve")).toEqual([""]);
  await expect(page.getByRole("option")).toHaveText(["Launch checklist", "Billing bug", "Onboarding copy"]);
  await page.keyboard.type("x");
  await expect(list).toHaveAttribute("aria-busy", "true");
  await expect.poll(() => loads(page, "resolve")).toEqual(["", "x"]);
  await expect(page.locator('[data-slot="trigger-menu-empty"]')).toHaveText("No matches");
  await page.keyboard.press("Backspace");
  await expect.poll(() => loads(page, "resolve")).toEqual(["", "x", ""]);
  await page.getByRole("option", { name: "Billing bug" }).click();
  await expect(token(editor)).toHaveText("Billing bug");
});

test("/ lists commands by group; a command asks for its arguments, and one with send sends", async ({
  page,
}) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("/");
  await expect(page.getByRole("group", { name: "Writing" }).getByRole("option")).toHaveText([/tone/]);
  await page.keyboard.type("ton");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-composer-trigger-hint]")).toHaveText("<tone>");
  await expect(page.getByRole("option")).toHaveText(["brief", "detailed"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(token(editor)).toHaveText("tone detailed");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("/stat");
  await page.keyboard.press("Enter");
  await expect.poll(() => drafts(page)).toEqual(["[@status](command:status) "]);
});

test("a held follow-up can be edited and sends when the turn ends", async ({ page }) => {
  const editor = await open(page, "case=full&engine&motion=none");
  await editor.pressSequentially("First draft");
  await editor.press("Enter");
  const queued = page.getByRole("listitem").filter({ has: page.getByText("First draft", { exact: true }) });
  await expect(queued).toBeVisible();
  await expect(editor).toHaveText("");
  expect(await drafts(page)).toEqual([]);
  await queued.focus();
  await queued.getByRole("button", { name: "Edit" }).click();
  await expect(editor).toHaveText("First draft");
  await expect(editor).toBeFocused();
  await editor.pressSequentially(" edited");
  await page.getByRole("button", { name: "Queue", exact: true }).click();
  const requeued = page
    .getByRole("listitem")
    .filter({ has: page.getByText("First draft edited", { exact: true }) });
  await expect(requeued).toBeVisible();
  await editor.pressSequentially("Next draft");
  await page.getByRole("button", { name: "Finish turn" }).click();
  await expect.poll(() => drafts(page)).toEqual(["First draft edited"]);
  await expect(requeued).toContainText("Sending");
  await settle(page, "resolve");
  await expect(requeued).toHaveCount(0);
  await expect(editor).toHaveText("Next draft");
});

test("a stashed draft returns only to an empty editor", async ({ page }) => {
  const editor = await open(page, "case=full&engine&motion=none");
  await editor.pressSequentially("Park this");
  await page.getByRole("button", { name: "Stash draft", exact: true }).click();
  await expect(editor).toHaveText("");
  await expect(editor).toBeFocused();
  await editor.pressSequentially("New draft");
  const restore = page.getByRole("button", { name: "Restore stashed draft" });
  await expect(restore).toBeDisabled();
  await editor.press("ControlOrMeta+a");
  await editor.press("Backspace");
  await restore.click();
  await expect(editor).toHaveText("Park this");
  await expect(editor).toBeFocused();
  expect(await drafts(page)).toEqual([]);
});

test("Web moves an initially hidden stash control into More without losing its binding", async ({
  page,
}, info) => {
  test.skip(layerOf(info) !== "web", "Uses authored Web control wrappers");
  const editor = await open(page, "case=full&engine&motion=none");
  await page.locator("ui-file-input-dropzone").evaluate((grid) => {
    grid.insertAdjacentHTML(
      "beforeend",
      `<kind-composer-controls style="width: 150px">
        <div style="display: contents"><button type="button" style="width: 75px">Scope</button></div>
        <div style="display: contents" data-stash-group>
          <kind-composer-stash hidden style="display: none"><button style="width: 220px">Stash here</button></kind-composer-stash>
        </div>
      </kind-composer-controls>`,
    );
  });
  const more = page.getByRole("button", { name: "More controls" });
  await expect(more).toBeHidden();
  await page.locator("[data-stash-group] kind-composer-stash").evaluate((el) => {
    el.removeAttribute("hidden");
    el.removeAttribute("style");
  });
  await editor.pressSequentially("Park this");
  await more.click();
  const stash = page
    .getByRole("dialog", { name: "More controls" })
    .getByRole("button", { name: "Stash draft" });
  await expect(stash).toBeVisible();
  await stash.click();
  await expect(editor).toHaveText("");
  await expect(page.getByRole("button", { name: "Restore stashed draft" })).toBeEnabled();
  expect(await drafts(page)).toEqual([]);
});

// A Trigger Menu that connects before its editor attaches writes these only once the editor changes, so every layer
// checks them after the first keystroke.
test("the first keystroke gives the editor its Trigger Menu attributes", async ({ page }) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("a");
  await expect(editor).toHaveAttribute("aria-autocomplete", "list");
  await expect(editor).toHaveAttribute("aria-haspopup", "listbox");
});

test("ArrowUp in an empty editor brings back the last prompt", async ({ page }) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.press("ArrowUp");
  await expect(editor).toHaveText("Summarize the open issues");
});

test("a pasted file over maxSize shows its error inline and can't be sent", async ({ page }) => {
  const editor = await open(page);
  await editor.click();
  await attach(editor, [{ name: "huge.txt", size: 4096, type: "text/plain" }], "paste");
  const attachments = page.getByRole("list", { name: "Attachments" });
  await expect(attachments.getByRole("listitem")).toContainText(["huge.txtFile is too large"]);
  await expect(page.getByRole("button", { name: "Send" })).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  expect(await drafts(page)).toEqual([]);
});

type Uploads = {
  kindUploads: {
    name: string;
    progress(value: number): void;
    resolve(): void;
    reject(): void;
    aborted: boolean;
  }[];
};
const uploads = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as Uploads).kindUploads.map(({ name, aborted }) => ({ name, aborted })),
  );
const settleUpload = (page: Page, index: number, how: "resolve" | "reject" | number) =>
  page.evaluate(
    ([index, how]) => {
      const upload = (window as unknown as Uploads).kindUploads[index as number];
      if (typeof how === "number") upload?.progress(how);
      else upload?.[how as "resolve" | "reject"]();
    },
    [index, how],
  );
const chip = (page: Page, name: string) =>
  page.locator('[data-slot="kind-attachments-item"]').filter({ hasText: name });

test("with upload, a chip shows how far its file has come, Send waits for it, and the result joins the draft", async ({
  page,
}) => {
  const editor = await open(page, "case=full&upload");
  await editor.click();
  await page.keyboard.type("see this");
  await attach(editor, [{ name: "notes.md", size: 600, type: "text/markdown" }], "paste");
  await expect(chip(page, "notes.md")).toHaveAttribute("data-uploading", "");
  await expect(chip(page, "notes.md").locator("[data-detail]")).toHaveText("Uploading 0%");
  await expect(page.getByRole("button", { name: "Send" })).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  expect(await drafts(page)).toEqual([]);
  await settleUpload(page, 0, 40);
  await expect(chip(page, "notes.md").locator("[data-detail]")).toHaveText("Uploading 40%");
  await settleUpload(page, 0, "resolve");
  await expect(chip(page, "notes.md")).not.toHaveAttribute("data-uploading", "");
  await expect(page.getByRole("button", { name: "Send" })).not.toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  await expect
    .poll(() =>
      page.evaluate(() =>
        (
          window as unknown as {
            kindComposer: { submissions: { draft: { attachments: { uploaded?: unknown }[] } }[] };
          }
        ).kindComposer.submissions.map(({ draft }) => draft.attachments.map((item) => item.uploaded)),
      ),
    )
    .toEqual([[{ url: "https://files.example/notes.md" }]]);
});

test("a failed upload says so and Enter or Retry starts it again; removing a chip aborts its upload", async ({
  page,
}) => {
  const editor = await open(page, "case=full&upload");
  await attach(
    editor,
    [
      { name: "notes.md", size: 600, type: "text/markdown" },
      { name: "todo.txt", size: 100, type: "text/plain" },
    ],
    "drop",
  );
  await expect.poll(() => uploads(page)).toHaveLength(2);
  await settleUpload(page, 0, "reject");
  const failed = chip(page, "notes.md");
  await expect(failed).toHaveAttribute("data-error", "upload");
  await expect(failed.locator("[data-detail]")).toHaveText("Upload failed");
  await expect(failed).toHaveAttribute("aria-keyshortcuts", "Delete Enter");
  await failed.locator('[data-slot="kind-attachments-retry"]').click();
  await expect(failed).toHaveAttribute("data-uploading", "");
  await settleUpload(page, 2, "reject");
  await expect(failed).toHaveAttribute("data-error", "upload");
  await failed.focus();
  await page.keyboard.press("Enter");
  await expect.poll(() => uploads(page)).toHaveLength(4);
  await chip(page, "todo.txt").focus();
  await page.keyboard.press("Delete");
  await expect
    .poll(() => uploads(page))
    .toEqual([
      { name: "notes.md", aborted: false },
      { name: "todo.txt", aborted: true },
      { name: "notes.md", aborted: false },
      { name: "notes.md", aborted: false },
    ]);
});

test("a controlled draft uploads its files too, once each", async ({ page }) => {
  const editor = await open(page, "case=full&upload&controlled");
  await attach(editor, [{ name: "notes.md", size: 600, type: "text/markdown" }], "paste");
  await expect(chip(page, "notes.md")).toHaveAttribute("data-uploading", "");
  await settleUpload(page, 0, "resolve");
  await expect(chip(page, "notes.md")).not.toHaveAttribute("data-uploading", "");
  expect(await uploads(page)).toEqual([{ name: "notes.md", aborted: false }]);
});

test("Delete removes the focused attachment and focus moves to its neighbor", async ({ page }) => {
  await open(page);
  const files = [
    { name: "a.txt", size: 10, type: "text/plain" },
    { name: "b.txt", size: 10, type: "text/plain" },
  ];
  await attach(page.locator('[data-slot="file-input-dropzone"]'), files, "drop");
  const items = page.getByRole("list", { name: "Attachments" }).getByRole("listitem");
  await expect(items).toHaveCount(2);
  await items.first().focus();
  await page.keyboard.press("Delete");
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText("b.txt");
  await expect(items.first()).toBeFocused();
  await expect(page.locator('[data-slot="kind-attachments-item"]')).toHaveCount(1);
  await expect(items.first()).toBeFocused();
});

test("removing the last attachment with Delete leaves focus in the editor", async ({ page }) => {
  const editor = await open(page);
  await attach(editor, [{ name: "a.txt", size: 10, type: "text/plain" }], "paste");
  const items = page.getByRole("list", { name: "Attachments" }).getByRole("listitem");
  await items.first().focus();
  await page.keyboard.press("Delete");
  await expect(editor).toBeFocused();
});

/** Records the editor's top at every frame until `stop` returns the path. */
const followEditor = async (page: Page) => {
  await page.evaluate(() => {
    const input = document.querySelector('[data-slot="kind-composer-input"]') as HTMLElement;
    const path: { x: number; y: number }[] = [];
    let following = true;
    // A new ResizeObserver reports once, after the frame's animation callbacks and just before it paints, so each
    // sample is what that frame shows.
    const record = () => {
      if (!following) return;
      const observer = new ResizeObserver(() => {
        observer.disconnect();
        path.push({ x: 0, y: input.getBoundingClientRect().y });
        requestAnimationFrame(record);
      });
      observer.observe(input);
    };
    path.push({ x: 0, y: input.getBoundingClientRect().y });
    record();
    Object.assign(window, {
      stopFollowing: () => {
        following = false;
        return [...path, { x: 0, y: input.getBoundingClientRect().y }];
      },
    });
  });
  return {
    stop: async () => {
      await settled(page);
      return page.evaluate(() =>
        (window as unknown as { stopFollowing(): { x: number; y: number }[] }).stopFollowing(),
      );
    },
  };
};

const attachThenRemove = async (page: Page, query: string) => {
  const editor = await open(page, query);
  const items = page.getByRole("list", { name: "Attachments" }).getByRole("listitem");
  const opening = await followEditor(page);
  await attach(editor, [{ name: "a.txt", size: 10, type: "text/plain" }], "paste");
  await expect(items).toHaveCount(1);
  const opened = await opening.stop();
  await items.first().focus();
  const closing = await followEditor(page);
  await page.keyboard.press("Delete");
  await expect(page.locator('[data-slot="kind-attachments-item"]')).toHaveCount(0);
  return { opened, closed: await closing.stop() };
};

test("the attachments area expands for the first chip and collapses after the last, so the editor slides", async ({
  page,
}) => {
  const { opened, closed } = await attachThenRemove(page, "case=full");
  for (const path of [opened, closed]) {
    const { total, largestStep } = travel(path);
    expect(total).toBeGreaterThan(40);
    expect(largestStep).toBeLessThan(total / 2);
  }
  expect(closed.at(-1)?.y).toBeCloseTo(opened[0]?.y ?? Number.NaN, 0);
});

test("a chip attached while the area collapses reverses it without growing past its height", async ({
  page,
}) => {
  const editor = await open(page);
  await attach(editor, [{ name: "a.txt", size: 10, type: "text/plain" }], "paste");
  await settled(page);
  const items = page.getByRole("list", { name: "Attachments" }).getByRole("listitem");
  await items.first().focus();
  const heights = await page.evaluate(async () => {
    const area = document.querySelector('[data-slot="kind-composer-attachments"]') as HTMLElement;
    const frames = (count: number) =>
      Array.from({ length: count }).reduce<Promise<number[]>>(
        async (list) =>
          new Promise((resolve) =>
            requestAnimationFrame(async () =>
              resolve([...(await list), area.getBoundingClientRect().height]),
            ),
          ),
        Promise.resolve([]),
      );
    const open = area.getBoundingClientRect().height;
    document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    await frames(8);
    const data = new DataTransfer();
    data.items.add(new File(["x"], "b.txt", { type: "text/plain" }));
    const paste = new ClipboardEvent("paste", { bubbles: true, cancelable: true });
    Object.defineProperty(paste, "clipboardData", { value: data });
    document.querySelector('[data-slot="token-input-editor"]')?.dispatchEvent(paste);
    return { open, path: await frames(40) };
  });
  expect(Math.max(...heights.path)).toBeLessThanOrEqual(heights.open + 1);
  await expect
    .poll(async () => (await page.locator('[data-slot="kind-composer-attachments"]').boundingBox())?.height)
    .toBeCloseTo(heights.open, 0);
});

test('with motion="none" the attachments area opens and closes at once', async ({ page }) => {
  const { opened, closed } = await attachThenRemove(page, "case=full&motion=none");
  for (const path of [opened, closed]) {
    const { total, largestStep } = travel(path);
    expect(total).toBeGreaterThan(40);
    expect(largestStep).toBe(total);
  }
});

test("Stop takes Send's place only while pending, and only with onStop", async ({ page }) => {
  let editor = await open(page);
  await editor.click();
  await page.keyboard.type("go");
  await page.keyboard.press("Enter");
  await expect(form(page)).toHaveAttribute("data-pending", "");
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);

  editor = await open(page, "case=full&stop");
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);
  await editor.click();
  await page.keyboard.type("go");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Send" })).toHaveCount(0);
  await page.getByRole("button", { name: "Stop" }).click();
  expect(await stops(page)).toEqual([1]);
  await settle(page, "reject");
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);
});

// Samples the input part's height now and for 30 frames, and whether the motion helper held a height on it.
const watchHeight = (page: Page) =>
  page.evaluate(() => {
    const input = document.querySelector('[data-slot="kind-composer-input"]') as HTMLElement;
    // The height before the change, then each frame's, read in its animation frame callback.
    const seen = { heights: [input.getBoundingClientRect().height], animated: false };
    (window as unknown as { heightWatch: typeof seen }).heightWatch = seen;
    const sample = () => {
      seen.heights.push(input.getBoundingClientRect().height);
      if (input.style.height) seen.animated = true;
      if (seen.heights.length < 31) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
const heightWatch = async (page: Page) => {
  await page.waitForFunction(
    () => (window as unknown as { heightWatch: { heights: number[] } }).heightWatch.heights.length >= 31,
  );
  return page.evaluate(
    () => (window as unknown as { heightWatch: { heights: number[]; animated: boolean } }).heightWatch,
  );
};

test("the prompt eases its height as it grows a line, and changes at once under reduced motion", async ({
  page,
}) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("one");
  await watchHeight(page);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  const grew = await heightWatch(page);
  expect(grew.animated).toBe(true);
  const [first, last] = [grew.heights[0] as number, grew.heights.at(-1) as number];
  expect(last).toBeGreaterThan(first);
  expect(grew.heights.some((height) => height > first + 1 && height < last - 1)).toBe(true);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await watchHeight(page);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("three");
  expect((await heightWatch(page)).animated).toBe(false);
});

test("Send grows back in where Stop was, as Stop grew in", async ({ page }) => {
  const editor = await open(page, "case=full&stop");
  await editor.click();
  await page.keyboard.type("go");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  const frames = await page.evaluate(async () => {
    (window as unknown as Fixture).kindComposer.submissions.at(-1)?.reject();
    for (let frame = 0; frame < 30; frame++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const send = document.querySelector<HTMLElement>('[data-slot="kind-composer-submit"]');
      // The motion helper runs one animation per property.
      const scale = send
        ?.getAnimations()
        .map((animation) => (animation.effect as KeyframeEffect).getKeyframes()[0]?.transform)
        .find(Boolean);
      if (scale) return scale;
    }
    return "";
  });
  expect(frames).toMatch(/scale\(0\.6\)/);
});

const pasteOn = (target: Locator, data: { text?: string; file?: string }) =>
  target.evaluate((el, { text, file }) => {
    const clipboard = new DataTransfer();
    if (text) clipboard.setData("text/plain", text);
    if (file) clipboard.items.add(new File(["x"], file, { type: "text/plain" }));
    const event = new ClipboardEvent("paste", { bubbles: true, cancelable: true, composed: true });
    // Firefox gives a constructed ClipboardEvent an empty copy of `clipboardData`.
    Object.defineProperty(event, "clipboardData", { value: clipboard });
    el.dispatchEvent(event);
  }, data);

test("with focusOnOpen the prompt takes focus as the composer opens and its draftKey changes", async ({
  page,
}) => {
  const editor = await open(page, "case=full&focus&draft");
  await expect(editor).toBeFocused();
  await page
    .locator("h1, body")
    .first()
    .click({ position: { x: 2, y: 2 } });
  await expect(editor).not.toBeFocused();
  await page.evaluate(() => (window as unknown as { setDraftKey(key: string): void }).setDraftKey("chat-2"));
  await expect(editor).toBeFocused();
  const elsewhere = page.getByRole("textbox", { name: "Elsewhere" });
  await elsewhere.focus();
  await page.evaluate(() => (window as unknown as { setDraftKey(key: string): void }).setDraftKey("chat-3"));
  await expect(elsewhere).toBeFocused();
});

test("with focusOnPaste a paste outside any field goes into the prompt, but not one into another field", async ({
  page,
}) => {
  const editor = await open(page, "case=full&focus");
  await page.keyboard.type("see ");
  await page.locator("body").click({ position: { x: 2, y: 2 } });
  await pasteOn(page.locator("body"), { text: "[pasted] text" });
  await expect(editor).toBeFocused();
  await expect(editor).toHaveText("see [pasted] text");
  await pasteOn(page.locator("body"), { file: "notes.txt" });
  await expect(chip(page, "notes.txt")).toBeVisible();
  const elsewhere = page.getByRole("textbox", { name: "Elsewhere" });
  await pasteOn(elsewhere, { text: "kept out", file: "kept.txt" });
  await expect(editor).toHaveText("see [pasted] text");
  await expect(chip(page, "kept.txt")).toHaveCount(0);
});

test("has no axe violations with tokens and attachments", async ({ page }) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("Ask @gra");
  await page.keyboard.press("Enter");
  await attach(editor, [{ name: "huge.txt", size: 4096, type: "text/plain" }], "paste");
  await expect(page.getByRole("listitem")).toHaveCount(1);
  await settled(page);
  const { violations } = await new AxeBuilder({ page }).include("#root").analyze();
  expect(violations).toEqual([]);
});

test("is a live UI SDK primitive: stop while pending, and an agent needs a person", async ({ page }) => {
  const editor = await open(page, "case=full&stop");
  await expectAgentActions(page, "Message", ["insertToken", "removeAttachment", "setValue", "submit"]);
  const refused = await page.evaluate(() =>
    (window as unknown as Fixture).agent.act({ steps: [{ ref: "Message", action: "submit" }] }),
  );
  expect(refused.ok).toBe(false);
  await editor.click();
  await page.keyboard.type("go");
  await page.keyboard.press("Enter");
  await expectAgentActions(page, "Message", [
    "insertToken",
    "removeAttachment",
    "setValue",
    "stop",
    "submit",
  ]);
});

test("Attachments is a live UI SDK primitive with a remove action", async ({ page }) => {
  await page.goto("/?c=composer&case=attachments");
  const list = page.getByRole("list", { name: "Files" });
  await expect(list.getByRole("listitem")).toHaveCount(3);
  await expect(list.locator("img")).toHaveCount(1);
  await expect(list.locator("img")).toBeVisible();
  await expectAgentActions(page, "Files", ["remove"]);
});

test("an attachment with an undecodable image keeps its file icon and doesn't report an upload error", async ({
  page,
}) => {
  const editor = await open(page);
  await attach(editor, [{ name: "broken.png", size: 10, type: "image/png" }], "paste");
  const chip = page.getByRole("list", { name: "Attachments" }).getByRole("listitem");
  const image = chip.locator("img");
  await expect
    .poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth === 0))
    .toBe(true);
  await expect(image).toBeHidden();
  await expect(chip.locator("[data-icon]")).toBeVisible();
  await expect(chip).not.toHaveAttribute("data-error");
});

const chips = {
  root: '[data-slot="kind-attachments"]',
  row: '[data-slot="kind-attachments-item"]',
  name: "[data-name]",
  host: "kindAttachments",
};
const openChips = async (page: Page, motion?: string) => {
  await page.goto(`/?c=composer&case=attachments${motion ? `&motion=${motion}` : ""}`);
  await expect(page.locator(chips.row)).toHaveCount(3);
  await settled(page);
};

test("a removed chip leaves inert, then the chips after it slide into its place without a jump", async ({
  page,
}) => {
  await openChips(page);
  const { leaving, exit, paths } = await watchExit(page, { ...chips, id: "a" });
  expect(leaving).toEqual([{ inert: true, hidden: "true" }]);
  expect(exit).toContain("opacity");
  await expect(page.locator(chips.row)).toHaveCount(2);
  for (const name of ["notes.md", "archive.zip"]) {
    const { total, largestStep } = travel(paths[name] ?? []);
    expect(total).toBeGreaterThan(20);
    expect(largestStep).toBeLessThan(total / 2);
  }
  const { x } = (await page.locator(chips.row).first().boundingBox()) ?? { x: Number.NaN };
  expect(paths["notes.md"]?.at(-1)?.x).toBeCloseTo(x, 0);
});

test("under reduced motion a removed chip only fades, and nothing after it slides", async ({ page }) => {
  await openChips(page, "reduced");
  const { leaving, exit, slid } = await watchExit(page, { ...chips, id: "a" });
  expect({ leaving, exit, slid }).toEqual({
    leaving: [{ inert: true, hidden: "true" }],
    exit: ["opacity"],
    slid: [],
  });
});

test('with motion="none" a removed chip leaves at once', async ({ page }) => {
  await openChips(page, "none");
  const { leaving, slid } = await watchExit(page, { ...chips, id: "a" });
  expect({ leaving, slid }).toEqual({ leaving: [], slid: [] });
  await expect(page.locator(chips.row)).toHaveCount(2);
});

test("a chip removed and added again plays its entrance", async ({ page }) => {
  await openChips(page);
  await watchExit(page, { ...chips, id: "a" });
  expect(await addBack(page, { ...chips, id: "a", text: "diagram.png" })).toBe(true);
});

test("when the host removes the focused chip, focus moves to the next one", async ({ page }) => {
  await openChips(page);
  const items = page.getByRole("list", { name: "Files" }).getByRole("listitem");
  await items.filter({ hasText: "notes.md" }).focus();
  await page.evaluate(() =>
    (window as unknown as { kindAttachments: { remove(id: string): void } }).kindAttachments.remove("b"),
  );
  await expect(items.filter({ hasText: "archive.zip" })).toBeFocused();
  await expect(page.locator(chips.row)).toHaveCount(2);
  await expect(items.filter({ hasText: "archive.zip" })).toBeFocused();
});

test("an edit the owner cancels puts the editor back to the draft", async ({ page }) => {
  const editor = await open(page);
  await editor.click();
  await page.keyboard.type("kept");
  await page.evaluate(() => Object.assign(window, { refuseEdits: true }));
  await page.keyboard.type("x");
  await expect(editor).toHaveText("kept");
});

test("kind-composer wires content added after it connects", async ({ page }, testInfo) => {
  test.skip(!isWebElements(testInfo), "web elements only");
  await open(page);
  await page.evaluate(() => {
    const form = document.querySelector("kind-composer form") as HTMLFormElement;
    const late = document.createElement("kind-composer");
    document.querySelector("kind-composer")?.remove();
    document.body.append(late);
    late.append(form);
  });
  const editor = page.getByRole("textbox", { name: "Prompt" });
  await editor.click();
  await page.keyboard.type("late");
  type KindComposer = HTMLElement & { value: { text: string } };
  await expect
    .poll(() => page.locator("kind-composer").evaluate((c: KindComposer) => c.value.text))
    .toBe("late");
});

const saved = (page: Page) =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem("kind-drafts") ?? "{}") as Record<string, { text: string }>,
  );
const remount = async (page: Page) => {
  await page.evaluate(() => (window as unknown as Fixture).unmountComposer());
  await expect(form(page)).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { remountComposer(): void }).remountComposer());
};
const restoredStatus = (page: Page) => page.locator("[data-slot=kind-composer-restored][role=status]");

test("a remount with the same draftKey restores text and tokens and announces it; the next edit hides it", async ({
  page,
}) => {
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
  let editor = await open(page, "case=full&draft");
  await expect(restoredStatus(page)).toBeHidden();
  await editor.click();
  await page.keyboard.type("Ask @gra");
  await page.keyboard.press("Enter");
  await page.keyboard.type("now");
  await expect
    .poll(() => saved(page))
    .toEqual({ "chat-1": expect.objectContaining({ text: expect.any(String) }) });
  await remount(page);
  editor = page.getByRole("textbox", { name: "Prompt" });
  await expect(editor).toContainText(/^Ask .*Grace Hopper.* now$/);
  await expect(editor.locator("[data-slot=token-input-token]")).toHaveCount(1);
  await expect(restoredStatus(page)).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { kindAnnounced: string[] }).kindAnnounced))
    .toContain("Draft restored");
  await expectAgentActions(page, "Message", [
    "discardDraft",
    "insertToken",
    "removeAttachment",
    "setValue",
    "submit",
  ]);
  await editor.click();
  await page.keyboard.type("!");
  await expect(restoredStatus(page)).toBeHidden();
});

test("Discard empties a restored draft and its storage, and focus moves to the editor", async ({ page }) => {
  let editor = await open(page, "case=full&draft");
  await editor.click();
  await page.keyboard.type("keep me");
  await remount(page);
  editor = page.getByRole("textbox", { name: "Prompt" });
  await expect(editor).toHaveText("keep me");
  await page.getByRole("button", { name: "Discard" }).focus();
  await page.keyboard.press("Enter");
  await expect(editor).toHaveText("");
  await expect(restoredStatus(page)).toBeHidden();
  await expect(editor).toBeFocused();
  expect(await saved(page)).toEqual({});
});

test("a resolved submission clears only the submitted snapshot from storage", async ({ page }) => {
  let editor = await open(page, "case=full&draft");
  await editor.click();
  await page.keyboard.type("sent");
  await page.keyboard.press("Enter");
  await settle(page, "resolve");
  await expect(editor).toHaveText("");
  expect(await saved(page)).toEqual({});

  await page.keyboard.type("first");
  await page.keyboard.press("Enter");
  await page.keyboard.type(" and more");
  await settle(page, "resolve");
  await expect(editor).toHaveText("first and more");
  await remount(page);
  editor = page.getByRole("textbox", { name: "Prompt" });
  await expect(editor).toHaveText("first and more");
});

test("a changed draftKey restores its draft into an empty editor, never over text", async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem("kind-drafts", JSON.stringify({ "chat-2": { text: "other chat", tokens: [] } })),
  );
  const setDraftKey = (key: string) =>
    page.evaluate((k) => (window as unknown as { setDraftKey(key: string): void }).setDraftKey(k), key);
  let editor = await open(page, "case=full&draft");
  await setDraftKey("chat-2");
  await expect(editor).toHaveText("other chat");
  await expect(restoredStatus(page)).toBeVisible();

  await page.evaluate(() => (window as unknown as Fixture).unmountComposer());
  editor = await open(page, "case=full&draft&draftKey=chat-3");
  await editor.click();
  await page.keyboard.type("typed");
  await setDraftKey("chat-2");
  await expect(editor).toHaveText("typed");
  await expect(restoredStatus(page)).toBeHidden();
  await page.keyboard.type("!");
  await expect
    .poll(() => saved(page))
    .toMatchObject({ "chat-2": { text: "other chat" }, "chat-3": { text: "typed!" } });
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await expect(editor).toHaveText("other chat");
  expect(Object.keys(await saved(page))).toEqual(["chat-2"]);
});

test("a storage whose writes throw leaves typing working", async ({ page }) => {
  const editor = await open(page, "case=full&draft=throws");
  await editor.click();
  await page.keyboard.type("still works");
  await expect(editor).toHaveText("still works");
  await page.keyboard.press("Enter");
  expect(await drafts(page)).toEqual(["still works"]);
});

test("a controlled composer with draftKey never touches storage", async ({ page }, testInfo) => {
  test.skip(layerOf(testInfo) !== "react", "controlled value is a React prop");
  await page.addInitScript(() =>
    localStorage.setItem("kind-drafts", JSON.stringify({ "chat-1": { text: "stale", tokens: [] } })),
  );
  const editor = await open(page, "case=full&draft&controlled");
  await editor.click();
  await page.keyboard.type("owned");
  await expect(editor).toHaveText("owned");
  expect(
    await page.evaluate(() => (window as unknown as { kindDrafts: { calls: string[] } }).kindDrafts.calls),
  ).toEqual([]);
});
