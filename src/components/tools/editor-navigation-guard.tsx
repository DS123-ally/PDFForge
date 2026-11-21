"use client";

import { useLayoutEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  captureWorkspaceToolSlug,
  readWorkspaceSlug,
} from "@/lib/privacy/tool-location";
import { registerEditorGuard } from "@/lib/tools/request-editor-switch";

function historyIndex(): number | undefined {
  return (
    window as Window & { navigation?: { currentEntry?: { index: number } } }
  ).navigation?.currentEntry?.index;
}

/** Mounted only while leaving the editor would lose work. */
export function EditorNavigationGuard() {
  const [leave, setLeave] = useState<(() => void) | null>(null);

  useLayoutEffect(() => {
    let editorUrl = new URL(window.location.href);
    const workspace = editorUrl.pathname === "/workspace";
    const slug = workspace ? captureWorkspaceToolSlug() : undefined;
    let editorIndex = historyIndex();
    let editorState = window.history.state;
    let approved = false;
    let afterRestore: (() => void) | undefined;
    const editor = { workspaceSlug: slug, confirm: ask };
    let release = registerEditorGuard(editor);

    function leavesEditor(url: URL) {
      if (url.pathname !== editorUrl.pathname) return true;
      return (
        workspace &&
        url.hash !== "#main-content" &&
        readWorkspaceSlug(url.hash) !== slug
      );
    }

    function ask(proceed: () => void) {
      setLeave(() => () => {
        approved = true;
        release();
        proceed();
      });
    }

    function onClick(event: MouseEvent) {
      if (
        approved ||
        event.defaultPrevented ||
        event.button !== 0 ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey
      )
        return;
      const link =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (
        !(link instanceof HTMLAnchorElement) ||
        link.hasAttribute("download") ||
        (link.target && link.target !== "_self")
      )
        return;
      const url = new URL(link.href, editorUrl);
      if (url.origin !== editorUrl.origin || !leavesEditor(url)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      ask(() => link.click());
    }

    // Back and Forward update the URL before popstate. Restore the editor entry
    // before the workspace or Next router sees the change, then replay on discard.
    function onHistory(event: Event) {
      if (approved) return;
      const url = new URL(window.location.href);
      const index = historyIndex();
      if (!leavesEditor(url)) {
        editorUrl = url;
        editorIndex = index;
        editorState = window.history.state;
        if (afterRestore) {
          event.stopImmediatePropagation();
          const restored = afterRestore;
          afterRestore = undefined;
          restored();
        }
        return;
      }
      event.stopImmediatePropagation();
      if (afterRestore) return;
      if (
        index !== undefined &&
        editorIndex !== undefined &&
        index !== editorIndex
      ) {
        const offset = editorIndex - index;
        afterRestore = () => ask(() => window.history.go(-offset));
        window.history.go(offset);
      } else {
        // Older browsers expose no entry index. Keep the attempted destination
        // immediately behind the restored editor so Discard can still reach it.
        window.history.pushState(editorState, "", editorUrl.href);
        ask(() => window.history.back());
      }
    }

    function onUnload(event: BeforeUnloadEvent) {
      if (approved) return;
      event.preventDefault();
      event.returnValue = true;
    }

    // A link handler can cancel its own navigation (for example, to show the
    // install prompt). Scope an approval to that attempt if the editor stays.
    function rearm() {
      if (approved) {
        approved = false;
        release = registerEditorGuard(editor);
      }
    }

    window.addEventListener("pointerdown", rearm, true);
    window.addEventListener("keydown", rearm, true);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onHistory, true);
    window.addEventListener("hashchange", onHistory, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      release();
      window.removeEventListener("pointerdown", rearm, true);
      window.removeEventListener("keydown", rearm, true);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onHistory, true);
      window.removeEventListener("hashchange", onHistory, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, []);

  return (
    <Modal
      open={leave !== null}
      title="Discard unsaved edits?"
      onClose={() => setLeave(null)}
    >
      <p>Switching tools will discard your unsaved edits to this PDF.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" autoFocus onClick={() => setLeave(null)}>
          Keep editing
        </Button>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setLeave(null);
            leave?.();
          }}
        >
          Discard edits and switch
        </Button>
      </div>
    </Modal>
  );
}
