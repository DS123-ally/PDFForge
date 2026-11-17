import { providerLabel, type ChatProvider } from "@/lib/ai/chat-config";

const MAX_FRAME_CHARACTERS = 1024 * 1024;
const MAX_STREAM_BYTES = 4 * 1024 * 1024;
const MAX_ANSWER_CHARACTERS = 250_000;

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export async function readChatTextStream(
  response: Response,
  onText: (text: string) => void,
  signal?: AbortSignal,
  provider: ChatProvider = "gemini",
) {
  const label = providerLabel(provider);
  if (!response.body) throw new Error(`${label} returned no response stream.`);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  let streamBytes = 0;
  let doneSignal = false;
  let completed = false;
  const cancel = () => {
    void reader.cancel(signal?.reason).catch(() => undefined);
  };
  signal?.addEventListener("abort", cancel, { once: true });

  function append(value: unknown) {
    if (typeof value !== "string" || !value) return;
    if (answer.length + value.length > MAX_ANSWER_CHARACTERS)
      throw new Error(
        "The answer exceeded the supported length. Ask a shorter question.",
      );
    answer += value;
    onText(value);
  }

  function handleFrame(frame: string) {
    if (frame.length > MAX_FRAME_CHARACTERS)
      throw new Error(`${label} sent an oversized response event.`);
    const data = frame
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) return;
    if (data === "[DONE]") {
      if (provider === "openai" || provider === "compatible") completed = true;
      doneSignal = true;
      return;
    }

    let event: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(data);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
        throw new Error();
      event = parsed as Record<string, unknown>;
    } catch {
      throw new Error(`${label} sent an unreadable response.`);
    }
    const error = object(event.error);
    const interaction = object(event.interaction);
    const interactionError = object(interaction.error);
    if (
      event.error ||
      event.event_type === "interaction.failed" ||
      event.type === "error"
    ) {
      const message = error.message ?? interactionError.message;
      throw new Error(
        typeof message === "string" && message
          ? message.slice(0, 500)
          : `${label} could not finish the answer.`,
      );
    }

    const delta = object(event.delta);
    if (provider === "gemini") {
      if (event.event_type === "step.delta" && delta.type === "text")
        append(delta.text);
      else if (event.event_type === "interaction.completed") {
        if (interaction.status !== "completed")
          throw new Error(`${label} could not finish the answer.`);
        completed = true;
        doneSignal = true;
      }
    } else if (provider === "anthropic") {
      if (event.type === "content_block_start") {
        const block = object(event.content_block);
        if (block.type === "text") append(block.text);
      } else if (
        event.type === "content_block_delta" &&
        delta.type === "text_delta"
      ) {
        append(delta.text);
      } else if (
        event.type === "message_delta" &&
        delta.stop_reason != null &&
        !["end_turn", "stop_sequence"].includes(String(delta.stop_reason))
      ) {
        throw new Error(
          `${label} stopped before completing the answer (${String(delta.stop_reason).slice(0, 80)}).`,
        );
      } else if (event.type === "message_stop") {
        completed = true;
        doneSignal = true;
      }
    } else if (Array.isArray(event.choices)) {
      const choice = event.choices
        .map(object)
        .find((item) => item.index === 0 || item.index === undefined);
      if (!choice) return;
      append(object(choice.delta).content);
      if (choice.finish_reason != null) {
        if (choice.finish_reason !== "stop")
          throw new Error(
            `${label} stopped before completing the answer (${String(choice.finish_reason).slice(0, 80)}).`,
          );
        completed = true;
      }
    }
  }

  try {
    signal?.throwIfAborted();
    if (
      response.headers
        .get("Content-Type")
        ?.split(";")[0]
        .trim()
        .toLowerCase() !== "text/event-stream"
    )
      throw new Error(
        `${label} did not return a supported event stream. Check the provider and model settings.`,
      );
    while (!doneSignal) {
      const { done, value } = await reader.read();
      signal?.throwIfAborted();
      if (done) {
        buffer += decoder.decode();
        break;
      }
      streamBytes += value.byteLength;
      if (streamBytes > MAX_STREAM_BYTES)
        throw new Error(`${label} sent more response data than supported.`);
      buffer += decoder.decode(value, { stream: true });
      // Leave a trailing CR in the buffer until the next network chunk arrives.
      buffer = buffer.replace(/\r\n/g, "\n");
      let boundary = buffer.indexOf("\n\n");
      while (boundary >= 0) {
        signal?.throwIfAborted();
        handleFrame(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
        if (doneSignal) break;
        boundary = buffer.indexOf("\n\n");
      }
      if (buffer.length > MAX_FRAME_CHARACTERS)
        throw new Error(`${label} sent an oversized response event.`);
    }
    if (buffer.trim() && !doneSignal) handleFrame(buffer);
    signal?.throwIfAborted();
    if (!completed)
      throw new Error(`${label}'s response was interrupted. Try again.`);
    if (!answer.trim())
      throw new Error(`${label} returned no answer. Try a shorter question.`);
    return answer;
  } finally {
    signal?.removeEventListener("abort", cancel);
    cancel();
    reader.releaseLock();
  }
}
