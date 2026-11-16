type PdfChatRequest = {
  apiKey: string;
  context: string;
  history: Array<{ role: "user" | "model"; text: string }>;
  question: string;
};

function waitForRetry(delay: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, delay);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", abort, { once: true });
  });
}

function retryAfterMs(value: string | null) {
  if (!value) return 0;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? 0 : Math.max(0, date - Date.now());
}

export async function requestPdfChat(
  body: PdfChatRequest,
  onStatus: (status: string) => void,
  signal: AbortSignal,
) {
  const serialized = JSON.stringify(body);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    signal.throwIfAborted();
    onStatus(attempt === 0 ? "Asking Gemini..." : "Trying Gemini again...");
    const response = await fetch("/api/chat-with-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: serialized,
      cache: "no-store",
      signal,
    });
    // Return an accepted stream immediately; never replay an answer in progress.
    if (response.ok) return response;
    const result = await response.json().catch(() => null);
    const message =
      typeof result?.error === "string"
        ? result.error
        : "Could not get an answer from Gemini. Please try again.";
    const retryAfter = retryAfterMs(response.headers.get("Retry-After"));
    if (response.status !== 503 || attempt === 2 || retryAfter > 30_000) {
      throw new Error(message);
    }
    const delay = Math.max(
      2000 * 2 ** attempt + Math.floor(Math.random() * 501),
      retryAfter,
    );
    onStatus(
      `Gemini is busy. Retrying in ${Math.ceil(delay / 1000)} seconds (${attempt + 1} of 2)...`,
    );
    await waitForRetry(delay, signal);
  }
  throw new Error("Gemini is still busy. Please try again in a minute.");
}
