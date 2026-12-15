import { expect, type Page, test } from "@playwright/test";

// A durable run through `WorkflowChatTransport`, its stream dropped and answered from the page. Connection Status
// follows the transport's reconnects through `createChatConnection`'s `fetch`.
type Resume = {
  start(text: string): void;
  drop(): void;
  answer(): void;
  finish(text: string): void;
  requests(): string[];
  stops(): { chatId: string; text: string | undefined }[];
};

// Calls the page's `kindResume` handle.
const call = <Name extends keyof Resume>(page: Page, name: Name, ...args: Parameters<Resume[Name]>) =>
  page.evaluate(
    ([name, args]) => {
      const resume = (window as unknown as { kindResume: Record<string, (...args: unknown[]) => unknown> })
        .kindResume;
      return resume[name]?.(...args);
    },
    [name, args] as const,
  ) as Promise<ReturnType<Resume[Name]>>;

const pill = (page: Page) => page.locator('[data-connection-status-part="root"]');
const answer = (page: Page) => page.getByRole("article", { name: "Assistant message" });

async function streaming(page: Page) {
  await page.goto("/?c=ai-sdk-chat&case=resume");
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  await prompt.fill("Deploy it");
  await prompt.press("Enter");
  await expect.poll(async () => (await call(page, "requests")).length).toBe(1);
  await call(page, "start", "Deploying");
  await expect(answer(page)).toContainText("Deploying");
}

test("a dropped stream reads Reconnecting, then resumes into the same message", async ({ page }) => {
  await streaming(page);
  await expect(pill(page)).toBeHidden();

  await call(page, "drop");
  await expect(pill(page)).toHaveAccessibleName("Reconnecting");
  // The transport reconnects by itself, so there's no Retry to race it.
  await expect(pill(page).getByRole("button", { name: "Retry" })).toHaveCount(0);
  expect(await call(page, "requests")).toEqual(["POST /api/chat", "GET /api/chat/run-1/stream?startIndex=4"]);

  await call(page, "answer");
  await call(page, "finish", " to staging");
  await expect(answer(page)).toHaveAttribute("data-status", "complete");
  await expect(answer(page)).toHaveCount(1);
  await expect(answer(page)).toContainText("Deploying to staging");
  await expect(pill(page)).toBeHidden();
});

test("reconnects that run out read Offline, and Retry resumes the run", async ({ page }) => {
  await streaming(page);
  await call(page, "drop");
  // Two reconnects that answer nothing: the transport gives up.
  for (const count of [2, 3]) {
    await expect.poll(async () => (await call(page, "requests")).length).toBe(count);
    await call(page, "answer");
    await call(page, "drop");
  }
  await expect(pill(page)).toHaveAccessibleName("Offline");
  await pill(page).getByRole("button", { name: "Retry" }).click();
  await expect(pill(page)).toHaveAccessibleName("Reconnecting");
  expect((await call(page, "requests")).at(-1)).toBe("GET /api/chat/chat-1/stream?startIndex=0");
  await call(page, "answer");
  await call(page, "start", "Deploying");
  await call(page, "finish", " again");
  await expect(answer(page)).toHaveCount(1);
  await expect(answer(page)).toContainText("Deploying again");
  await expect(pill(page)).toBeHidden();
});

test("Stop tells the stop endpoint with the answer so far, and nothing reconnects", async ({ page }) => {
  await streaming(page);
  await page.getByRole("button", { name: "Stop generating" }).click();
  await expect(answer(page)).toHaveAttribute("data-status", "aborted");
  expect(await call(page, "stops")).toEqual([{ chatId: "chat-1", text: "Deploying" }]);
  expect(await call(page, "requests")).toEqual(["POST /api/chat"]);
  await expect(pill(page)).toBeHidden();
});
