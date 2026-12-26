import { expect, type Page, test } from "@playwright/test";

type Fixture = { kindAiChat: { failNext(message?: string): void; push(text: string): void; end(): void } };

const assistant = (page: Page) => page.getByRole("article", { name: "Assistant message" });
const prompt = (page: Page) => page.getByRole("textbox", { name: "Prompt" });

const open = async (page: Page, variant = "chat") => {
  await page.goto(`/?c=ai-sdk-chat&case=${variant}`);
  await expect(prompt(page)).toBeVisible();
};

/** Sends a script's name, which the fixture's scripted model plays. */
const send = async (page: Page, script: string) => {
  await prompt(page).fill(script);
  await prompt(page).press("Enter");
  await expect(page.getByRole("article", { name: "Your message" }).last()).toContainText(script);
};

test("a sent prompt streams its answer as Markdown", async ({ page }) => {
  await open(page);
  await expect(page.getByText("Ask anything", { exact: true }).first()).toBeVisible();
  await send(page, "text");
  await expect(assistant(page)).toContainText("Here is a short answer in a few words.");
  await expect(assistant(page)).toHaveAttribute("data-status", "complete");
  await expect(page.getByRole("button", { name: "Send" })).toBeVisible();
});

for (const variant of ["chat", "chat-flat"]) {
  test(`${variant}: a selection survives a streamed Markdown paragraph becoming a heading`, async ({
    page,
  }) => {
    await open(page, variant);
    await send(page, "endless");
    await expect(assistant(page)).toContainText("Thinking about");
    const chunk = (text: string) =>
      page.evaluate((text) => (window as unknown as Fixture).kindAiChat.push(text), text);
    await chunk("\n\nSelected words");
    const paragraph = assistant(page).locator("p").filter({ hasText: "Selected words" });
    await expect(paragraph).toHaveText("Selected words");
    await paragraph.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      window.getSelection()?.removeAllRanges();
      window.getSelection()?.addRange(range);
    });
    await expect.poll(() => page.evaluate(() => String(window.getSelection()))).toBe("Selected words");
    if (variant === "chat") {
      await expect(page.locator('[data-slot="kind-conversation-viewport"]')).not.toHaveAttribute(
        "data-following",
      );
    }
    await chunk("\n--------------\n\n");
    await expect(assistant(page).getByRole("heading", { name: "Selected words" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => String(window.getSelection()))).toBe("Selected words");
    await page.evaluate(() => (window as unknown as Fixture).kindAiChat.end());
  });
}

test("activity narration speaks each response once, never over Composer or Message", async ({ page }) => {
  // Every text the announcer regions show, unfiltered, so one announcement replacing another shows as a gap.
  await page.addInitScript(() => {
    const writes: string[] = [];
    const last = new Map<Element, string>();
    Object.assign(window, { writes });
    new MutationObserver((records) => {
      for (const { target } of records) {
        const element = target instanceof Element ? target : target.parentElement;
        const region = element?.closest("[data-ui-sdk-announcer]");
        if (!region) continue;
        const text = region.textContent?.trim() ?? "";
        if (text && text !== last.get(region)) writes.push(text);
        last.set(region, text);
      }
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
  const writes = () => page.evaluate(() => (window as Window & { writes?: string[] }).writes);
  await open(page, "activity");
  expect(await writes()).toEqual([]);
  await send(page, "endless");
  await page.evaluate(() => (window as unknown as Fixture).kindAiChat.push("A streamed chunk"));
  await expect(assistant(page)).toContainText("A streamed chunk");
  await page.getByRole("button", { name: "Stop generating" }).click();
  await expect(assistant(page)).toHaveAttribute("data-status", "aborted");
  await expect.poll(writes).toEqual(["Sending", "Response stopped"]);
  await assistant(page).getByRole("button", { name: "Regenerate" }).click();
  await expect.poll(writes).toEqual(["Sending", "Response stopped", "Responding"]);
  await page.evaluate(() => (window as unknown as Fixture).kindAiChat.end());
  await expect.poll(writes).toEqual(["Sending", "Response stopped", "Responding", "Response complete"]);
  await page.evaluate(() => (window as unknown as Fixture).kindAiChat.failNext());
  await send(page, "text");
  // The scripted failure comes within the announcer's 100 ms window, so Message's words may replace "Sending".
  await expect.poll(async () => (await writes())?.at(-1)).toBe("Response failed");
  expect((await writes())?.slice(4).filter((text) => text !== "Sending")).toEqual(["Response failed"]);
});

test("a sent message rises to the top of the chat and its answer streams below it", async ({ page }) => {
  await open(page, "history-10");
  await send(page, "text");
  await expect(assistant(page).last()).toContainText("Here is a short answer");
  const top = () =>
    page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-slot="kind-conversation-row"]')];
      const sent = rows.filter((row) => row.querySelector('[aria-label="Your message"]')).at(-1);
      const view = document.querySelector('[data-slot="kind-conversation-viewport"]');
      return Math.round((sent?.getBoundingClientRect().top ?? 0) - (view?.getBoundingClientRect().top ?? 0));
    });
  // The content's top padding sits above it, as above the first message; offsets round to whole pixels.
  await expect.poll(async () => Math.abs((await top()) - 24)).toBeLessThanOrEqual(1);
});

test("a returning reader sees what's new since their last visit, and where the chat begins", async ({
  page,
}) => {
  await open(page, "visited");
  const since = page.locator('[data-slot="kind-conversation-new-since"]:not([hidden])');
  await expect(since).toHaveCount(1);
  await expect(since).toHaveText("New since your last visit");
  // The reader last saw `h6`; `h7`, an answer, follows the divider in its row, with `h8` and `h9` after it.
  const row = page.locator('[data-slot="kind-conversation-row"]', { has: since });
  await expect(row.getByRole("article")).toHaveAccessibleName("Assistant message");
  const after = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-slot="kind-conversation-row"]')].sort(
      (a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top,
    );
    return (
      rows.length -
      rows.findIndex((each) => each.querySelector('[data-slot="kind-conversation-new-since"]:not([hidden])'))
    );
  });
  expect(after).toBe(3);
  await page.locator('[data-slot="kind-conversation-viewport"]').evaluate((el) => el.scrollTo(0, 0));
  await expect(page.locator('[data-slot="kind-conversation-earlier"]')).toHaveText(
    "Beginning of conversation",
  );
});

test("extensions and components reach an answer's text and its reasoning", async ({ page }) => {
  await open(page, "math");
  const answer = assistant(page);
  await expect(
    answer.locator('[data-slot="kind-message-content"] > [data-slot="kind-markdown"] math'),
  ).toBeVisible();
  await answer.getByRole("button", { name: /^Thought/ }).click();
  await expect(answer.locator('[data-slot="kind-reasoning-content"] math')).toBeVisible();
  await expect(answer.locator('[data-slot="kind-markdown"] kbd')).toHaveText(Array(2).fill("integrate(x^2)"));
});

test("find paints an answer's own words, in both its parts, and none of its reasoning's", async ({
  page,
}) => {
  await open(page, "search-parts");
  await page.keyboard.press("ControlOrMeta+f");
  await page.getByRole("search", { name: "Search in conversation" }).getByRole("searchbox").fill("rollout");
  const painted = () =>
    page.evaluate(() =>
      [...(CSS.highlights.get("kind-search") ?? [])].map((range) => {
        const { startContainer } = range as Range;
        const reasoning = startContainer.parentElement?.closest('[data-slot="kind-reasoning"]');
        return `${reasoning ? "reasoning: " : ""}${startContainer.textContent} -> ${range}`;
      }),
    );
  await expect
    .poll(painted)
    .toEqual([
      "How far is the rollout? -> rollout",
      "First rollout. -> rollout",
      "Second rollout. -> rollout",
      "Last rollout. -> rollout",
    ]);
});

test("Stop ends the answer, which reads Stopped until the next send", async ({ page }) => {
  await open(page);
  await send(page, "endless");
  await expect(assistant(page)).toContainText("Thinking about");
  await page.getByRole("button", { name: /^(Stop generating|Cancel sending)$/ }).click();
  await expect(assistant(page)).toHaveAttribute("data-status", "aborted");
  await expect(assistant(page)).toContainText("Stopped");
  await send(page, "text");
  await expect(assistant(page).last()).toContainText("Here is a short answer");
  await expect(assistant(page).first()).not.toContainText("Stopped");
});

test("a failed request shows its error, and Retry sends it again", async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as unknown as Fixture).kindAiChat.failNext("Network error"));
  await send(page, "text");
  const failed = page.getByRole("article", { name: "Your message" });
  await expect(failed).toHaveAttribute("data-status", "error");
  await expect(failed).toContainText("Network error");
  await failed.getByRole("button", { name: "Retry" }).click();
  await expect(assistant(page)).toContainText("Here is a short answer in a few words.");
  await expect(failed).not.toHaveAttribute("data-status", "error");
});

test("a steered answer reads as the person's turn where the model saw it", async ({ page }) => {
  await open(page, "steered");
  const turns = page.getByRole("article");
  await expect(turns).toHaveCount(4);
  const names = ["Your message", "Assistant message", "Your message", "Assistant message"];
  const words = [
    "weather in Paris",
    "Checking Paris, France.",
    "Use Paris, Texas instead.",
    "Paris, Texas is sunny.",
  ];
  for (const [index, name] of names.entries()) {
    await expect(turns.nth(index)).toHaveAccessibleName(name);
    await expect(turns.nth(index)).toContainText(words[index] as string);
  }
});

test("a client tool's renderer answers it, and the answer shows", async ({ page }) => {
  await open(page);
  await send(page, "client");
  await assistant(page).getByRole("button", { name: "Pick teal" }).click();
  await expect(assistant(page).locator("[data-color]")).toHaveText("Picked teal");
});

test("reasoning streams, then collapses once the answer arrives", async ({ page }) => {
  await open(page);
  await send(page, "reasoning");
  await expect(assistant(page)).toContainText("Two branches are merged.");
  const thought = assistant(page).getByRole("button", { name: /^Thought/ });
  await expect(thought).toHaveAttribute("aria-expanded", "false");
  await thought.click();
  await expect(assistant(page)).toContainText("Check the branches first.");
});

test("a tool call streams its input, then completes and the model goes on", async ({ page }) => {
  await open(page);
  await send(page, "tool");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toContainText("Read a file");
  await expect(tool).toHaveAttribute("data-status", "complete");
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
});

test("a source renders under the answer, and a sent file above the prompt", async ({ page }) => {
  await open(page);
  await send(page, "sources");
  await expect(assistant(page).getByRole("button", { name: "Used 1 source" })).toBeVisible();

  await open(page, "file");
  const files = page.getByRole("list", { name: "Files" });
  await expect(files).toContainText("notes.txt");
  await expect(assistant(page)).toContainText("The notes say hello.");
});

test("Approve runs the tool, and the model goes on", async ({ page }) => {
  await open(page);
  await send(page, "approval");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toHaveAttribute("data-status", "awaiting-input");
  await tool.getByRole("button", { name: "Approve" }).click();
  await expect(tool).toHaveAttribute("data-status", "complete");
  await expect(tool).toContainText("Approved");
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
});

test("Deny keeps the tool from running, and says so", async ({ page }) => {
  await open(page);
  await send(page, "approval");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await tool.getByRole("button", { name: "Deny" }).click();
  await expect(tool).toHaveAttribute("data-status", "cancelled");
  await expect(tool).toContainText("Denied");
});

test("an approval shows the policy's reason, and an automatic denial says so", async ({ page }) => {
  await open(page);
  await send(page, "approval");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toContainText("Deletes a branch on the remote");
  await expect(tool.getByRole("button", { name: /^Always allow/ })).toHaveCount(0);
  // A new message waits for the open request's answer.
  await tool.getByRole("button", { name: "Deny" }).click();

  await send(page, "denial");
  const refused = assistant(page).last().locator('[data-slot="kind-tool"]');
  await expect(refused).toHaveAttribute("data-status", "cancelled");
  await expect(refused).toContainText("Denied automatically");
});

test("Always allow approves, and the server approves the next call itself", async ({ page }) => {
  await open(page);
  await send(page, "always");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await tool.getByRole("button", { name: "Always allow search_docs in this chat" }).click();
  await expect(tool).toHaveAttribute("data-status", "complete");
  await expect(tool).toContainText("Always allowed search_docs in this chat");

  await send(page, "always");
  const next = assistant(page).last().locator('[data-slot="kind-tool"]');
  await expect(next).toHaveAttribute("data-status", "complete");
  await expect(next).toContainText("Approved automatically");
  await expect(next.getByRole("button", { name: "Approve" })).toHaveCount(0);
});

test("a request past its deadline reads Expired, and the run goes on", async ({ page }) => {
  await page.clock.install();
  await open(page, "expiry");
  await send(page, "approval");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toContainText("Decide in 1 min");
  await page.clock.fastForward(61_000);
  await expect(tool).toContainText("Expired before a decision");
  await expect(tool).not.toContainText("Denied");
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
});

test("a turn that fails after Approve continues on Retry without asking again", async ({ page }) => {
  await open(page);
  await send(page, "approval");
  await page.evaluate(() => (window as unknown as Fixture).kindAiChat.failNext("Network error"));
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await tool.getByRole("button", { name: "Approve" }).click();
  await expect(assistant(page)).toHaveAttribute("data-status", "error");
  await expect(tool).toContainText("Approved");
  await assistant(page).getByRole("button", { name: "Retry" }).click();
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
  await expect(assistant(page)).toHaveCount(1);
  await expect(tool.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await expect(tool).toContainText("Approved");
});

test("a command shows as a Terminal that asks to run it, then reads its exit code", async ({ page }) => {
  await open(page);
  await send(page, "terminal");
  const terminal = assistant(page).locator('[data-slot="kind-terminal"]');
  await expect(terminal.locator('[data-slot="kind-terminal-title"]')).toHaveText("Run npm test?");
  await expect(terminal).toContainText("Runs on your machine");
  await expect(terminal.getByRole("button", { name: /^Always allow/ })).toHaveCount(0);
  await terminal.locator('[data-slot="kind-confirmation-approve"]').click();
  await expect(terminal.locator('[data-slot="kind-terminal-exit"]')).toHaveText("Exit 1");
  await expect(terminal).toContainText("1 failing");
  await expect(assistant(page).locator('[data-slot="kind-tool"]')).toHaveCount(0);
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
});

test("a patch shows its file as a Diff inside the Tool", async ({ page }) => {
  await open(page);
  await send(page, "patch");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toHaveAttribute("data-status", "complete");
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
  await tool.locator('[data-slot="kind-tool-trigger"]').click();
  const diff = tool.locator('[data-slot="kind-diff"]');
  await expect(diff).toBeVisible();
  await expect(diff).toContainText("src/sign-in.ts");
  await expect(diff).toContainText("return true;");
});

test("an output renderer shows inside the Tool, which keeps its title", async ({ page }) => {
  await open(page);
  await send(page, "weather");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool.locator('[data-slot="kind-tool-title"]')).toHaveText("Weather in Lisbon");
  await expect(tool).toHaveAttribute("data-status", "complete");
  await tool.locator('[data-slot="kind-tool-trigger"]').click();
  await expect(tool.locator('[data-slot="kind-tool-output"]')).toHaveText("Sunny, 21 °C");
  await expect(tool.locator('[data-slot="kind-tool-input"]')).toContainText("Lisbon");
});

test("a render replaces the Tool, and a hidden tool shows nothing", async ({ page }) => {
  await open(page);
  await send(page, "render");
  await expect(assistant(page).locator("[data-user-card]")).toHaveText("Ada Lovelace");
  await expect(assistant(page).locator('[data-slot="kind-tool"]')).toHaveCount(0);

  await send(page, "hidden");
  const last = assistant(page).last();
  await expect(last).toContainText("Merged branches are cleaned up.");
  await expect(last.locator('[data-slot="kind-tool"], [data-slot="kind-terminal"]')).toHaveCount(0);
});

test("seeded calls keep their renderers, and a data part renders through its own", async ({ page }) => {
  await open(page, "tools");
  await expect(assistant(page).locator('[data-slot="kind-terminal-exit"]')).toHaveText("Exit 1");
  await expect(assistant(page).locator('[data-slot="kind-diff"]')).toHaveCount(1);
  await expect(assistant(page).locator("[data-user-card]")).toHaveText("Ada Lovelace");
  await expect(assistant(page).locator('[data-slot="kind-tool"]')).toHaveCount(3);
  await expect(assistant(page).locator("[data-forecast]")).toHaveText("Lisbon, 19 °C");
});

test("a failed call whose renderer has `retry` offers Retry, which calls it", async ({ page }) => {
  await open(page, "tools");
  const failed = assistant(page).locator('[data-slot="kind-tool"][data-status="error"]');
  await failed.getByRole("button", { name: "Search docs" }).click();
  await failed.getByRole("button", { name: "Retry" }).click();
  expect(
    await page.evaluate(
      () => (window as unknown as { kindAiChat: { retried: string[] } }).kindAiChat.retried,
    ),
  ).toEqual(["c6"]);
});

test("follow-ups from a data part show under the last answer once it's done, and a press sends one", async ({
  page,
}) => {
  await open(page, "follow-ups");
  const followUps = page.getByRole("group", { name: "Follow-ups" });
  await expect(followUps.getByRole("button")).toHaveText(["How do I fix it?", "Show a short answer"]);
  await followUps.getByRole("button", { name: "Show a short answer" }).click();
  await expect(page.getByRole("article", { name: "Your message" }).last()).toContainText("text");
  await expect(followUps).toHaveCount(0);
  await expect(assistant(page).last()).toContainText("Here is a short answer");
  // The new answer has no follow-ups of its own.
  await expect(assistant(page).last()).toHaveAttribute("data-status", "complete");
  await expect(followUps).toHaveCount(0);
});

test("follow-ups wait while the answer waits on the person, as Send does", async ({ page }) => {
  await open(page, "follow-ups-always");
  await send(page, "approval");
  const tool = assistant(page).locator('[data-slot="kind-tool"]');
  await expect(tool).toHaveAttribute("data-status", "awaiting-input");
  const followUps = page.getByRole("group", { name: "Follow-ups" });
  await expect(followUps).toHaveCount(0);
  await tool.getByRole("button", { name: "Approve" }).click();
  await expect(assistant(page)).toContainText("Merged branches are cleaned up.");
  await expect(followUps.getByRole("button")).toHaveText(["Tell me more"]);
});
