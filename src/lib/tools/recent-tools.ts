import { getTool, tools, type ToolDefinition } from "@/config/tools";
import { persistencePolicy } from "@/lib/privacy/persistence";

const storageKey = "forge.recent-tools.v1";

export function readRecentTools(): ToolDefinition[] {
  try {
    const names: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (!Array.isArray(names)) return [];

    const recent: ToolDefinition[] = [];
    for (const name of names) {
      const tool = tools.find((entry) => entry.title === name);
      if (tool && !recent.includes(tool)) recent.push(tool);
      if (recent.length === persistencePolicy.recentToolLimit) break;
    }
    return recent;
  } catch {
    return [];
  }
}

export function rememberTool(slug: string) {
  const tool = getTool(slug);
  if (!tool) return;

  const save = () => {
    const names = readRecentTools().map((entry) => entry.title);
    const recent = [tool.title, ...names.filter((name) => name !== tool.title)];
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(recent.slice(0, persistencePolicy.recentToolLimit)),
      );
    } catch {
      // Browsers can disable storage or run out of space. Search still works.
    }
  };

  // Serialize updates from different tabs when the browser supports Web Locks.
  if (navigator.locks) {
    void navigator.locks.request(storageKey, save).catch(save);
  } else {
    save();
  }
}
