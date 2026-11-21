import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

import { expect, test, type Page } from "./local-test";

type ChatMock = {
  mode: "complete" | "stream" | "waiting" | "busy";
  answer: string;
  requests: Array<{
    context: string;
    question: string;
    provider: string;
    model: string;
    apiKey: string;
    baseUrl?: string;
  }>;
  copied: string[];
  cancelled: number;
  emit: (text: string) => void;
  finish: () => void;
};
declare global {
  interface Window {
    __pdfChatTest: ChatMock;
  }
}

test.use({ serviceWorkers: "block" });
test.beforeEach(async ({ page }) => {
  // Never contact a real AI service, even if the client mock is bypassed.
  await page.route("**/api/chat-with-pdf", (route) => route.abort());
  await page.addInitScript(() => {
    const state: ChatMock = (window.__pdfChatTest = {
      mode: "complete",
      answer: "Revenue was 42. [report.pdf, page 3]",
      requests: [],
      copied: [],
      cancelled: 0,
      emit() {},
      finish() {},
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          state.copied.push(text);
        },
      },
    });
    const nativeFetch = window.fetch.bind(window);
    window.fetch = async (input, options) => {
      if (input !== "/api/chat-with-pdf") return nativeFetch(input, options);
      const body = JSON.parse(String(options?.body));
      state.requests.push(body);
      if (state.mode === "busy")
        return Response.json({ error: "Gemini is busy" }, { status: 503 });
      if (state.mode === "waiting")
        return new Promise((_resolve, reject) => {
          options?.signal?.addEventListener(
            "abort",
            () => reject(options.signal?.reason),
            { once: true },
          );
        });
      let open = true;
      return new Response(
        new ReadableStream({
          start(controller) {
            const encoder = new TextEncoder();
            const frame = (event: object) =>
              controller.enqueue(
                encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
              );
            state.emit = (text) => {
              if (open)
                frame(
                  body.provider === "anthropic"
                    ? {
                        type: "content_block_delta",
                        delta: { type: "text_delta", text },
                      }
                    : body.provider === "openai" ||
                        body.provider === "compatible"
                      ? {
                          choices: [
                            {
                              index: 0,
                              delta: { content: text },
                              finish_reason: null,
                            },
                          ],
                        }
                      : {
                          event_type: "step.delta",
                          delta: { type: "text", text },
                        },
                );
            };
            state.finish = () => {
              if (!open) return;
              frame(
                body.provider === "anthropic"
                  ? { type: "message_stop" }
                  : body.provider === "openai" || body.provider === "compatible"
                    ? {
                        choices: [
                          { index: 0, delta: {}, finish_reason: "stop" },
                        ],
                      }
                    : {
                        event_type: "interaction.completed",
                        interaction: { status: "completed" },
                      },
              );
              open = false;
              controller.close();
            };
            state.emit(state.answer);
            if (state.mode === "complete") state.finish();
          },
          cancel() {
            open = false;
            state.cancelled += 1;
          },
        }),
        { headers: { "Content-Type": "text/event-stream" } },
      );
    };
  });
});

async function sourcePdf(green = false) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (let pageNumber = 1; pageNumber <= 3; pageNumber++) {
    const page = pdf.addPage([320, 420]);
    page.drawRectangle({
      x: 0,
      y: 340,
      width: 320,
      height: 80,
      color:
        pageNumber === 3
          ? green
            ? rgb(0.1, 0.8, 0.1)
            : rgb(0.1, 0.1, 0.8)
          : rgb(0.8, 0.1, 0.1),
    });
    page.drawText(
      pageNumber === 3 ? "Revenue was 42." : `Introduction ${pageNumber}`,
      { x: 20, y: 300, size: 20, font },
    );
  }
  return Buffer.from(await pdf.save());
}

async function setupChat(
  page: Page,
  duplicate = false,
  provider = "gemini",
  model = "my-own-text-model",
) {
  await page.goto("/ai-tools/chat-with-pdf");
  await expect(
    page.getByRole("button", { name: "Find a tool", exact: true }),
  ).toBeEnabled();
  const setupToggle = page.getByRole("button", { name: "Connection settings" });
  if (await setupToggle.isVisible()) await setupToggle.click();
  await page.getByLabel("Provider", { exact: true }).selectOption(provider);
  if (provider === "compatible")
    await page
      .getByLabel("API base URL", { exact: true })
      .fill("https://api.example.com/v1");
  await page.getByLabel("Model ID", { exact: true }).fill(model);
  await page
    .getByLabel("API key", { exact: true })
    .fill("fake-key-for-browser-test");
  await page
    .getByRole("button", { name: "Save connection", exact: true })
    .click();
  if (await setupToggle.isVisible()) await setupToggle.click();
  const files = [
    {
      name: "report.pdf",
      mimeType: "application/pdf",
      buffer: await sourcePdf(),
    },
  ];
  if (duplicate)
    files.push({
      name: "report.pdf",
      mimeType: "application/pdf",
      buffer: await sourcePdf(true),
    });
  const choosing = page.waitForEvent("filechooser");
  await page
    .getByRole("form", { name: "Message composer" })
    .getByRole("button", { name: "Attach PDFs" })
    .click();
  await (await choosing).setFiles(files);
  await expect(
    page.getByText(duplicate ? "2 PDFs ready" : "1 PDF ready", { exact: true }),
  ).toBeVisible();
}

async function ask(page: Page, question = "What was the revenue?") {
  await page
    .getByRole("textbox", { name: "Ask a question", exact: true })
    .fill(question);
  await page
    .getByRole("button", { name: "Send question", exact: true })
    .click();
}

test("aligns the setup and conversation panels and keeps the question box in reach on phones", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ai-tools/chat-with-pdf");
  const chat = page.getByRole("region", { name: "Chat with PDF", exact: true });
  const setup = page.getByRole("complementary", { name: "Chat setup" });
  const log = chat.getByRole("log");
  const question = chat.getByRole("textbox", { name: "Ask a question" });
  const [left, right] = await Promise.all([
    setup.boundingBox(),
    chat.boundingBox(),
  ]);
  expect(left!.y).toBeCloseTo(right!.y, 0);
  expect(left!.y + left!.height).toBeCloseTo(right!.y + right!.height, 0);
  expect(left!.x + left!.width).toBeCloseTo(right!.x, 0);
  expect(
    await log.evaluate((el) => el.scrollHeight - el.clientHeight),
  ).toBeLessThanOrEqual(1);
  await page.screenshot({ path: testInfo.outputPath("desktop-layout.png") });

  await page.setViewportSize({ width: 390, height: 844 });
  const toggle = setup.getByRole("button", { name: "Connection settings" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(setup.getByLabel("Model ID")).toBeHidden();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  const box = await question.boundingBox();
  expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  await page.screenshot({ path: testInfo.outputPath("phone-layout.png") });
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await setup.getByLabel("Model ID").fill("chosen-model");
  await toggle.click();
  await toggle.click();
  await expect(setup.getByLabel("Model ID")).toHaveValue("chosen-model");
  await toggle.click();

  await page.setViewportSize({ width: 320, height: 568 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await log.boundingBox())!.height).toBeGreaterThan(100);
});

test("attaches and removes PDFs from the mobile composer before connecting", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/ai-tools/chat-with-pdf");
  await expect(
    page.getByRole("button", { name: "Find a tool", exact: true }),
  ).toBeEnabled();
  const toggle = page.getByRole("button", { name: "Connection settings" });
  const composer = page.getByRole("form", { name: "Message composer" });
  const attach = composer.getByRole("button", { name: "Attach PDFs" });
  const name = "Quarterly-report-".repeat(8) + "budget.pdf";
  const buffer = await sourcePdf();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(
    composer.getByRole("textbox", { name: "Ask a question" }),
  ).toBeDisabled();
  const choosing = page.waitForEvent("filechooser");
  await attach.focus();
  await attach.press("Enter");
  const chooser = await choosing;
  expect(chooser.isMultiple()).toBe(true);
  expect(await chooser.element().getAttribute("accept")).toContain(
    "application/pdf",
  );
  await chooser.setFiles(
    [name, "notes.pdf"].map((filename) => ({
      name: filename,
      buffer,
      mimeType: "application/pdf",
    })),
  );
  const attached = composer.getByRole("list", { name: "Attached PDFs" });
  await expect(attached.getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText("2 PDFs ready", { exact: true })).toBeVisible();
  expect(
    await composer.evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await composer.screenshot({
    path: testInfo.outputPath("mobile-attachments.png"),
  });
  await attached
    .getByRole("button", { name: `Remove ${name}`, exact: true })
    .click();
  await expect(attached.getByRole("listitem")).toHaveCount(1);
  await attached.getByRole("button", { name: "Remove notes.pdf" }).click();
  await expect(attached).toHaveCount(0);
  await expect(attach).toBeEnabled();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(await page.evaluate(() => window.__pdfChatTest.requests)).toHaveLength(
    0,
  );
});

test("long streaming answers scroll inside the conversation and preserve a reader's place", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setupChat(page);
  await page.evaluate(() => {
    window.__pdfChatTest.mode = "stream";
    window.__pdfChatTest.answer =
      "Supporting detail.\n".repeat(80) + "A".repeat(300);
  });
  await ask(page, "Q".repeat(200));
  const log = page.getByRole("log", { name: "Conversation messages" });
  await expect(log).toContainText("Supporting detail.");
  await expect
    .poll(() => log.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(100);
  expect(await log.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  const question = page.getByRole("textbox", { name: "Ask a question" });
  const before = await question.boundingBox();
  await log.evaluate(
    (el) =>
      new Promise<void>((resolve) => {
        el.addEventListener(
          "scroll",
          () => requestAnimationFrame(() => resolve()),
          { once: true },
        );
        el.scrollTop = 0;
      }),
  );
  await page.evaluate(() => window.__pdfChatTest.emit("More details arrived."));
  await expect(log).toContainText("More details arrived.");
  await expect.poll(() => log.evaluate((el) => el.scrollTop)).toBe(0);
  expect((await question.boundingBox())!.y).toBeCloseTo(before!.y, 0);
  await page.evaluate(() => window.__pdfChatTest.finish());
  await expect(
    page.getByRole("button", { name: "Send question" }),
  ).toBeVisible();
});

test("copies an answer and opens the cited page of the correct duplicate PDF on desktop and mobile", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await setupChat(page, true);
  await page.evaluate(() => {
    window.__pdfChatTest.answer =
      "Revenue was 42. [report (2).pdf, page 3] Unknown: [missing.pdf, page 1].";
  });
  await ask(page);
  await page.getByRole("button", { name: "Copy answer", exact: true }).click();
  expect(await page.evaluate(() => window.__pdfChatTest.copied)).toEqual([
    "Revenue was 42. [report (2).pdf, page 3] Unknown: [missing.pdf, page 1].",
  ]);
  const citation = page.getByRole("button", {
    name: "Open report (2).pdf, page 3",
    exact: true,
  });
  await expect(
    page.getByRole("button", { name: "Open missing.pdf, page 1" }),
  ).toHaveCount(0);
  await page
    .getByRole("region", { name: "Chat with PDF", exact: true })
    .screenshot({ path: testInfo.outputPath("chat-controls.png") });
  await citation.click();
  const dialog = page.getByRole("dialog", {
    name: "report (2).pdf · Page 3",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  const canvas = dialog.getByLabel("Rendered PDF page 3", { exact: true });
  await expect(canvas).toBeVisible();
  await expect(dialog.getByText("Rendering page", { exact: true })).toHaveCount(
    0,
  );
  const pixel = await canvas.evaluate((element: HTMLCanvasElement) => [
    ...element.getContext("2d")!.getImageData(10, 10, 1, 1).data,
  ]);
  expect(pixel[1]).toBeGreaterThan(150);
  expect(pixel[0]).toBeLessThan(100);
  await dialog.screenshot({ path: testInfo.outputPath("citation-page.png") });
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(citation).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  await citation.click();
  await expect(canvas).toBeVisible();
  expect(
    await dialog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await dialog.screenshot({ path: testInfo.outputPath("citation-mobile.png") });
  await dialog
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
});

test("Stop retains a partial answer, cancels the stream, and allows another question", async ({
  page,
}) => {
  await setupChat(page);
  await page.evaluate(() => {
    window.__pdfChatTest.mode = "stream";
    window.__pdfChatTest.answer = "First part of the answer.";
  });
  await ask(page);
  await expect(
    page.getByText("First part of the answer.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Attach PDFs" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Stop generating", exact: true })
    .click();
  await expect(
    page.getByText("Stopped · partial answer", { exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => window.__pdfChatTest.cancelled)).toBe(1);
  await page.evaluate(() =>
    window.__pdfChatTest.emit("This late text must not appear."),
  );
  await expect(page.getByText(/This late text/)).toHaveCount(0);
  await page.getByRole("button", { name: "Copy answer", exact: true }).click();
  expect(await page.evaluate(() => window.__pdfChatTest.copied)).toEqual([
    "First part of the answer.",
  ]);
  await page.evaluate(() => {
    window.__pdfChatTest.mode = "complete";
    window.__pdfChatTest.answer = "Second answer. [report.pdf, page 3]";
  });
  await ask(page, "Try a summary instead");
  await expect(
    page.getByRole("button", { name: "Copy answer", exact: true }),
  ).toHaveCount(2);
  await expect(
    page.getByRole("button", { name: "Open report.pdf, page 3", exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => window.__pdfChatTest.requests.length)).toBe(
    2,
  );
});

test("Stop cancels an overload retry and restores a question with no answer", async ({
  page,
}) => {
  await setupChat(page);
  await page.evaluate(() => {
    window.__pdfChatTest.mode = "busy";
  });
  await ask(page);
  await expect(
    page.getByText(/Google Gemini is busy. Retrying in/),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Stop generating", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Ask a question", exact: true }),
  ).toHaveValue("What was the revenue?");
  await expect(
    page.getByRole("button", { name: "Send question", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Copy answer", exact: true }),
  ).toHaveCount(0);
  await expect(
    page
      .getByRole("region", { name: "Chat with PDF", exact: true })
      .getByRole("alert"),
  ).toHaveCount(0);
  await page.waitForTimeout(3100);
  expect(await page.evaluate(() => window.__pdfChatTest.requests.length)).toBe(
    1,
  );
});

for (const provider of ["openai", "anthropic", "compatible"]) {
  test(`uses the selected ${provider} model, streams text, and keeps answer controls`, async ({
    page,
  }) => {
    const model = "account/my-future-model-v99";
    await setupChat(page, false, provider, model);
    await ask(page);
    await expect(
      page.getByRole("button", { name: "Copy answer", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: "Open report.pdf, page 3",
        exact: true,
      }),
    ).toBeVisible();
    const requests = await page.evaluate(() => window.__pdfChatTest.requests);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      provider,
      model,
      apiKey: "fake-key-for-browser-test",
    });
    expect(requests[0].baseUrl).toBe(
      provider === "compatible" ? "https://api.example.com/v1" : undefined,
    );
    await page
      .getByLabel("Provider", { exact: true })
      .selectOption(provider === "openai" ? "anthropic" : "openai");
    await expect(page.getByLabel("API key", { exact: true })).toHaveValue("");
    await expect(
      page.getByRole("textbox", { name: "Ask a question", exact: true }),
    ).toBeDisabled();
  });
}
