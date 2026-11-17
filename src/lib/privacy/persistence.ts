export const persistencePolicy = {
  indexedDB: false,
  localStorage: "opt-in",
  sessionStorage: false,
  analytics: false,
  cookies: false,
  recipeSettings: "opt-in",
  aiConnections: "opt-in",
} as const;
