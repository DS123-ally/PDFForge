"use client";

import { useCallback, useReducer, type SetStateAction } from "react";

type History<T> = { value: T; past: T[]; future: T[] };
type Action<T> =
  | { type: "commit" | "replace"; value: SetStateAction<T>; limit: number }
  | { type: "reset"; value: T }
  | { type: "undo"; limit: number }
  | { type: "redo"; limit: number };

function reduceHistory<T>(state: History<T>, action: Action<T>): History<T> {
  if (action.type === "reset")
    return { value: action.value, past: [], future: [] };
  if (action.type === "undo") {
    if (!state.past.length) return state;
    return {
      value: state.past.at(-1)!,
      past: state.past.slice(0, -1),
      future: [state.value, ...state.future].slice(0, action.limit),
    };
  }
  if (action.type === "redo") {
    if (!state.future.length) return state;
    return {
      value: state.future[0],
      past: [...state.past, state.value].slice(-action.limit),
      future: state.future.slice(1),
    };
  }
  const value =
    typeof action.value === "function"
      ? (action.value as (current: T) => T)(state.value)
      : action.value;
  if (Object.is(value, state.value)) return state;
  return action.type === "replace"
    ? { ...state, value }
    : {
        value,
        past: [...state.past, state.value].slice(-action.limit),
        future: [],
      };
}

// Session-only snapshots share unchanged objects and never persist document data.
export function useEditHistory<T>(initial: T, limit = 20) {
  const [state, dispatch] = useReducer(reduceHistory<T>, {
    value: initial,
    past: [],
    future: [],
  });
  const commit = useCallback(
    (value: SetStateAction<T>) => dispatch({ type: "commit", value, limit }),
    [limit],
  );
  const replace = useCallback(
    (value: SetStateAction<T>) => dispatch({ type: "replace", value, limit }),
    [limit],
  );
  const reset = useCallback(
    (value: T) => dispatch({ type: "reset", value }),
    [],
  );
  const undo = useCallback(() => dispatch({ type: "undo", limit }), [limit]);
  const redo = useCallback(() => dispatch({ type: "redo", limit }), [limit]);
  return {
    value: state.value,
    commit,
    replace,
    reset,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
  };
}
