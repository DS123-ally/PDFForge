import { readChatTextStream } from "@/lib/ai/chat-stream";

// Preserve the existing Gemini helper while sharing stream safety and
// cancellation behavior with the other supported providers.
export function readGeminiTextStream(
  response: Response,
  onText: (text: string) => void,
  signal?: AbortSignal,
) {
  return readChatTextStream(response, onText, signal, "gemini");
}
