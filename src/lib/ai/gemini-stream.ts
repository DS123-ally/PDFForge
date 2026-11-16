type GeminiEvent = {
  event_type?: string;
  delta?: { type?: string; text?: string };
  error?: { message?: string };
  interaction?: { status?: string; error?: { message?: string } };
};

export async function readGeminiTextStream(
  response: Response,
  onText: (text: string) => void,
) {
  if (!response.body) throw new Error("Gemini returned no response stream.");

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  let doneSignal = false;
  let completed = false;

  function handleFrame(frame: string) {
    const data = frame
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    if (!data) return;
    if (data === "[DONE]") {
      doneSignal = true;
      return;
    }

    let event: GeminiEvent;
    try {
      event = JSON.parse(data);
    } catch {
      throw new Error("Gemini sent an unreadable response.");
    }
    if (event.event_type === "step.delta" && event.delta?.type === "text") {
      const chunk = event.delta.text ?? "";
      answer += chunk;
      onText(chunk);
    } else if (event.event_type === "interaction.failed") {
      throw new Error(
        event.error?.message ??
          event.interaction?.error?.message ??
          "Gemini could not finish the answer.",
      );
    } else if (event.event_type === "interaction.completed") {
      if (event.interaction?.status === "completed") {
        completed = true;
        doneSignal = true;
      } else {
        throw new Error("Gemini could not finish the answer.");
      }
    }
  }

  try {
    while (!doneSignal) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, "\n");
      let boundary = buffer.indexOf("\n\n");
      while (boundary >= 0) {
        handleFrame(buffer.slice(0, boundary));
        buffer = buffer.slice(boundary + 2);
        if (doneSignal) break;
        boundary = buffer.indexOf("\n\n");
      }
    }
    if (buffer.trim() && !doneSignal) handleFrame(buffer);
    if (!completed) {
      throw new Error("Gemini's response was interrupted. Try again.");
    }
    if (!answer.trim()) {
      throw new Error("Gemini returned no answer. Try a shorter question.");
    }
    return answer;
  } finally {
    reader.releaseLock();
  }
}
