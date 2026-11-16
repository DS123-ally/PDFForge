export const persistencePolicy = {
  indexedDB: false,
  localStorage: "opt-in",
  sessionStorage: false,
  analytics: false,
  cookies: false,
  recipeSettings: "opt-in",
  geminiApiKey: "opt-in",
} as const;
