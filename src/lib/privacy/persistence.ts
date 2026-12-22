export const persistencePolicy = {
  indexedDB: false,
  localStorage: "recent-tool-names-and-opt-in-settings",
  recentToolLimit: 3,
  sessionStorage: false,
  analytics: false,
  cookies: false,
  recipeSettings: "opt-in",
  aiConnections: "opt-in",
  favoriteTools: "opt-in-tool-names",
} as const;
