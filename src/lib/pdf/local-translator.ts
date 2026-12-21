/** Browser-owned, on-device translation. No network translation fallback. */
export type LocalTranslator = {
  translate(text: string, options?: { signal?: AbortSignal }): Promise<string>;
  destroy(): void;
};

type TranslationPair = { sourceLanguage: string; targetLanguage: string };
type TranslatorApi = {
  availability(
    pair: TranslationPair,
  ): Promise<"available" | "downloadable" | "downloading" | "unavailable">;
  create(
    options: TranslationPair & {
      signal?: AbortSignal;
      monitor?: (monitor: EventTarget) => void;
    },
  ): Promise<LocalTranslator>;
};

export function getLocalTranslatorApi() {
  return (globalThis as unknown as { Translator?: TranslatorApi }).Translator;
}

export const translationLanguages = [
  ["en", "English"],
  ["hi", "Hindi"],
  ["mr", "Marathi"],
  ["bn", "Bengali"],
  ["ur", "Urdu"],
  ["ta", "Tamil"],
  ["te", "Telugu"],
  ["gu", "Gujarati"],
  ["ar", "Arabic"],
  ["zh", "Chinese (Simplified)"],
  ["zh-Hant", "Chinese (Traditional)"],
  ["nl", "Dutch"],
  ["fr", "French"],
  ["de", "German"],
  ["id", "Indonesian"],
  ["it", "Italian"],
  ["ja", "Japanese"],
  ["ko", "Korean"],
  ["pl", "Polish"],
  ["pt", "Portuguese"],
  ["ru", "Russian"],
  ["es", "Spanish"],
  ["th", "Thai"],
  ["tr", "Turkish"],
  ["uk", "Ukrainian"],
  ["vi", "Vietnamese"],
] as const;
