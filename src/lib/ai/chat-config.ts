export const CHAT_PROVIDERS = [
  { id: "gemini", label: "Google Gemini" },
  { id: "openai", label: "OpenAI" },
  { id: "anthropic", label: "Anthropic" },
  { id: "compatible", label: "Custom (OpenAI-compatible)" },
] as const;

export type ChatProvider = (typeof CHAT_PROVIDERS)[number]["id"];
export type ChatConnection = {
  provider: ChatProvider;
  model: string;
  baseUrl?: string;
};
export type SavedChatConnection = ChatConnection & { apiKey: string };

export const CONNECTION_STORAGE = "pdfforge:ai-connection";
export const LEGACY_KEY_STORAGE = "pdfforge:gemini-api-key";

export function isChatProvider(value: unknown): value is ChatProvider {
  return CHAT_PROVIDERS.some(({ id }) => id === value);
}

export function providerLabel(provider: ChatProvider) {
  return CHAT_PROVIDERS.find(({ id }) => id === provider)!.label;
}

// Validate persisted browser data before using it as a connection. The server
// independently validates custom endpoint addresses before making any request.
export function parseSavedConnection(
  value: string,
): SavedChatConnection | null {
  try {
    const data: unknown = JSON.parse(value);
    if (!data || typeof data !== "object") return null;
    const saved = data as Record<string, unknown>;
    if (
      !isChatProvider(saved.provider) ||
      typeof saved.model !== "string" ||
      !saved.model.trim() ||
      saved.model.length > 200 ||
      typeof saved.apiKey !== "string" ||
      !saved.apiKey.trim() ||
      saved.apiKey.length > 2000
    )
      return null;
    if (
      saved.provider === "compatible" &&
      (typeof saved.baseUrl !== "string" ||
        !saved.baseUrl.trim() ||
        saved.baseUrl.length > 2000)
    )
      return null;
    return {
      provider: saved.provider,
      model: saved.model.trim(),
      apiKey: saved.apiKey.trim(),
      ...(saved.provider === "compatible"
        ? { baseUrl: String(saved.baseUrl).trim() }
        : {}),
    };
  } catch {
    return null;
  }
}
