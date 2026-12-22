import { StrictMode, type ReactNode } from "react";
import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useEditHistory } from "@/hooks/use-edit-history";

it("restores edits in both directions in StrictMode, and discards redo after a new edit", () => {
  const { result } = renderHook(() => useEditHistory<number[]>([]), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <StrictMode>{children}</StrictMode>
    ),
  });
  act(() => result.current.commit((items) => [...items, 1]));
  act(() => result.current.commit((items) => [...items, 2]));
  act(() => result.current.undo());
  expect(result.current.value).toEqual([1]);
  act(() => result.current.redo());
  expect(result.current.value).toEqual([1, 2]);
  act(() => result.current.undo());
  act(() => result.current.commit((items) => [...items, 3]));
  expect(result.current.canRedo).toBe(false);
  act(() => result.current.redo());
  expect(result.current.value).toEqual([1, 3]);
});

it("bounds history and clears both stacks when switching or clearing documents", () => {
  const { result } = renderHook(() => useEditHistory(0, 2));
  act(() => {
    result.current.commit(1);
    result.current.commit(2);
    result.current.commit(3);
  });
  act(() => {
    result.current.undo();
    result.current.undo();
    result.current.undo();
  });
  expect(result.current.value).toBe(1);
  expect(result.current.canUndo).toBe(false);
  expect(result.current.canRedo).toBe(true);
  act(() => result.current.reset(9));
  expect(result.current.value).toBe(9);
  expect(result.current.canUndo).toBe(false);
  expect(result.current.canRedo).toBe(false);
});
