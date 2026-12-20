import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { SmartToolFinderPanel } from "@/components/tools/smart-tool-finder";
import { clearToolFiles, takeToolFiles } from "@/lib/files/tool-file-handoff";
import { createPngBytes, toArrayBuffer } from "../fixtures/pdf";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => {
  push.mockClear();
  Object.defineProperty(URL, "createObjectURL", {
    configurable: true,
    value: vi.fn(() => "blob:local-preview"),
  });
  Object.defineProperty(URL, "revokeObjectURL", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(() => {
  clearToolFiles();
  vi.restoreAllMocks();
});

it("suggests a compatible tool and hands over the original file only after confirmation", async () => {
  const user = userEvent.setup();
  const { container } = render(<SmartToolFinderPanel />);
  expect(container.querySelector("input[type=file]")).toBeNull();
  await user.click(
    screen.getByRole("button", { name: /help me choose a tool/i }),
  );
  const file = new File([toArrayBuffer(createPngBytes())], "photo.png", {
    type: "image/png",
  });
  fireEvent.change(container.querySelector("input[type=file]")!, {
    target: { files: [file] },
  });
  const suggestion = await screen.findByRole("button", {
    name: /images to pdf/i,
  });
  expect(push).not.toHaveBeenCalled();
  await user.click(suggestion);
  expect(push).toHaveBeenCalledWith("/workspace#images-to-pdf");
  expect(takeToolFiles("images-to-pdf")).toEqual([file]);
});
