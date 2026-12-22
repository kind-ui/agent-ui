import { expect, type Page, test } from "@playwright/test";

// Generative UI through an AI SDK chat: the page's route streams the model's answer through `genui().transform`,
// converts each request with `convertDataPart`, and the case renders `data-a2ui` parts as Surfaces with
// `surfaceState`.
type Fixture = {
  kindAiChat: { heard: string[]; send: (message: unknown) => Promise<void> };
};

const send = async (page: Page, text: string) => {
  const prompt = page.getByRole("textbox", { name: "Prompt" });
  await prompt.fill(text);
  await prompt.press("Enter");
};

const answers = (page: Page) => page.getByRole("article", { name: "Assistant message" });
const heard = (page: Page) => page.evaluate(() => (window as unknown as Fixture).kindAiChat.heard);

test("a recorded answer shows its text, then one surface, then its closing text", async ({ page }) => {
  await page.goto("/?c=ai-sdk-chat&case=genui");
  await send(page, "laptops");
  const answer = answers(page).first();
  await expect(answer).toHaveAttribute("data-status", "complete");
  const surfaces = answer.getByRole("group", { name: "Generated answer" });
  await expect(surfaces).toHaveCount(1);
  const surface = surfaces.first();
  await expect(surface.getByRole("table")).toContainText("Zenbook 14");
  await expect(surface).toContainText("Longest battery for the price");
  // In the order the model wrote them.
  const order = await answer.evaluate((root) => {
    const surface = root.querySelector("[data-slot=kind-surface]");
    // The answer's own text, not the surface's.
    const texts = [...root.querySelectorAll("[data-slot=kind-markdown]")]
      .filter((el) => !el.closest("[data-slot=kind-surface]"))
      .map((el) => ({
        text: el.textContent ?? "",
        before: surface ? !!(el.compareDocumentPosition(surface) & Node.DOCUMENT_POSITION_FOLLOWING) : false,
      }));
    return texts;
  });
  expect(order).toEqual([
    { text: "Here are the three laptops side by side, with my pick below.", before: true },
    { text: "Want me to look at refurbished models too?", before: false },
  ]);
});

test("an action goes back to the model, and its surface turns read-only once the reply comes", async ({
  page,
}) => {
  await page.goto("/?c=ai-sdk-chat&case=genui");
  await send(page, "laptops");
  const surface = answers(page).first().getByRole("group", { name: "Generated answer" });
  await expect(answers(page).first()).toHaveAttribute("data-status", "complete");
  await surface.getByRole("textbox", { name: "Email me when prices drop" }).fill("ada@example.com");
  await surface.getByRole("button", { name: "Watch prices" }).click();

  // The person's message is the action's `userMessage`.
  await expect(page.getByRole("article", { name: "Your message" }).last()).toContainText(
    "Watch these prices for me",
  );
  await expect(answers(page).last()).toContainText("I'll watch those prices.");
  const [, action] = await heard(page);
  expect(action).toContain("A2UI action:");
  const message = JSON.parse(action?.slice(action.indexOf("{")) ?? "{}");
  expect(message.action).toMatchObject({
    name: "watch_prices",
    surfaceId: "laptops",
    sourceComponentId: "watch",
    context: { email: "ada@example.com", models: ["air", "xps", "zen"] },
  });
  // An earlier answer's surface keeps its values but takes no more input.
  await expect(surface.getByRole("button", { name: "Watch prices" })).toBeDisabled();
  await expect(surface.getByRole("textbox", { name: "Email me when prices drop" })).toHaveValue(
    "ada@example.com",
  );
});

test("an action sent from an earlier answer's surface is dropped, and the model is told", async ({
  page,
}) => {
  await page.goto("/?c=ai-sdk-chat&case=genui");
  await send(page, "laptops");
  await expect(answers(page).first()).toHaveAttribute("data-status", "complete");
  await send(page, "laptops");
  await expect(answers(page)).toHaveCount(2);
  await expect(answers(page).last()).toHaveAttribute("data-status", "complete");
  // A double submit racing the next answer, as a person can't make from the page.
  await page.evaluate(
    (messageId) =>
      (window as unknown as Fixture).kindAiChat.send({
        parts: [
          { type: "text", text: "Watch these prices for me" },
          {
            type: "data-a2ui-action",
            data: {
              messageId,
              message: {
                version: "1.0",
                action: {
                  name: "watch_prices",
                  surfaceId: "laptops",
                  sourceComponentId: "watch",
                  timestamp: new Date().toISOString(),
                  context: {},
                },
              },
            },
          },
        ],
      }),
    // The route names its answers `genui-answer-<turn>`.
    "genui-answer-1",
  );
  await expect(answers(page)).toHaveCount(3);
  const said = (await heard(page)).at(-1);
  expect(said).toMatch(/An A2UI action on surface "laptops" was dropped/);
  expect(said).not.toContain("A2UI action:\n");
});

test("a block the server rejects shows an error in its place, between the text around it", async ({
  page,
}) => {
  await page.goto("/?c=ai-sdk-chat&case=genui");
  await send(page, "broken");
  const answer = answers(page).first();
  await expect(answer).toHaveAttribute("data-status", "complete");
  const notice = answer.getByText("Part of this answer couldn't be shown.");
  await expect(notice).toBeVisible();
  await expect(answer.getByRole("group", { name: "Generated answer" })).toHaveCount(0);
  const order = await answer.evaluate((root) =>
    [...root.querySelectorAll("[data-slot=kind-markdown], [data-notice-part=root], kind-notice")].map((el) =>
      el.matches("[data-slot=kind-markdown]") ? el.textContent : "notice",
    ),
  );
  expect(order.filter((each, index) => order.indexOf(each) === index)).toEqual([
    "Let me try.",
    "notice",
    "Sorry about that.",
  ]);
});
