type EditorGuard = {
  workspaceSlug?: string;
  confirm: (proceed: () => void) => void;
};

let activeEditor: EditorGuard | null = null;

export function registerEditorGuard(editor: EditorGuard) {
  activeEditor = editor;
  return () => {
    if (activeEditor === editor) activeEditor = null;
  };
}

export function guardedWorkspaceSlug() {
  return activeEditor?.workspaceSlug;
}

/** Give the active editor a chance to keep its changes before switching views. */
export function requestEditorSwitch(proceed: () => void) {
  if (activeEditor) activeEditor.confirm(proceed);
  else proceed();
}
