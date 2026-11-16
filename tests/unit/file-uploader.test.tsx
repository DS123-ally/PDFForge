import { createPngBytes, toArrayBuffer } from "../fixtures/pdf";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FileUploader } from "@/components/pdf/file-uploader";
import {
  clearToolFiles,
  stageToolFiles,
  takeToolFiles,
} from "@/lib/files/tool-file-handoff";

describe("FileUploader", () => {
  beforeEach(() => {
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

  it("adds and removes selected local files", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FileUploader acceptedTypes={["image"]} multiple />,
    );
    const input =
      container.querySelector<HTMLInputElement>("input[type='file']");
    const file = new File([toArrayBuffer(createPngBytes())], "receipt.png", {
      type: "image/png",
    });

    expect(input).not.toBeNull();
    fireEvent.change(input!, { target: { files: [file] } });

    expect(await screen.findByText("1 file ready")).toBeInTheDocument();
    expect(screen.getByText("receipt.png")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /remove receipt.png/i }),
    );

    await waitFor(() => {
      expect(screen.queryByText("receipt.png")).not.toBeInTheDocument();
    });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:local-preview");
  });

  it("reorders selected files with keyboard controls", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <FileUploader acceptedTypes={["image"]} allowReorder multiple />,
    );
    const input =
      container.querySelector<HTMLInputElement>("input[type='file']");
    const first = new File([toArrayBuffer(createPngBytes())], "alpha.png", {
      type: "image/png",
    });
    const second = new File([toArrayBuffer(createPngBytes())], "beta.png", {
      type: "image/png",
    });

    fireEvent.change(input!, { target: { files: [first, second] } });

    expect(await screen.findByText("2 files ready")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /move alpha.png down/i }),
    );

    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("beta.png");
    expect(items[1]).toHaveTextContent("alpha.png");
  });

  it("adopts a homepage handoff once under Strict Mode", async () => {
    const file = new File([toArrayBuffer(createPngBytes())], "handoff.png", {
      type: "image/png",
    });
    stageToolFiles("images-to-pdf", [file]);
    render(
      <StrictMode>
        <FileUploader
          acceptedTypes={["image"]}
          handoffTool="images-to-pdf"
          multiple
        />
      </StrictMode>,
    );
    expect(await screen.findByText("1 file ready")).toBeInTheDocument();
    expect(screen.getAllByText("handoff.png")).toHaveLength(1);
    expect(takeToolFiles("images-to-pdf")).toBeNull();
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("keeps mixed-selection errors visible until accepted files are confirmed", async () => {
    const ready = vi.fn();
    const { container } = render(
      <FileUploader acceptedTypes={["image"]} multiple onReady={ready} />,
    );
    const file = new File([toArrayBuffer(createPngBytes())], "valid.png", {
      type: "image/png",
    });
    const invalid = new File(["wrong type"], "notes.txt", {
      type: "text/plain",
    });
    fireEvent.change(container.querySelector("input[type=file]")!, {
      target: { files: [file, invalid] },
    });
    expect(await screen.findByText("1 file ready")).toBeInTheDocument();
    expect(screen.getByText("notes.txt:")).toBeInTheDocument();
    expect(ready).not.toHaveBeenCalled();
    await userEvent
      .setup()
      .click(
        screen.getByRole("button", { name: "Continue with 1 accepted file" }),
      );
    expect(ready).toHaveBeenCalledWith([expect.objectContaining({ file })]);
  });

  it("rejects a multi-file drop for single-file tools without discarding extras", async () => {
    const ready = vi.fn();
    const { container } = render(
      <FileUploader acceptedTypes={["image"]} onReady={ready} />,
    );
    const files = ["first.png", "second.png"].map(
      (name) =>
        new File([toArrayBuffer(createPngBytes())], name, {
          type: "image/png",
        }),
    );
    fireEvent.change(container.querySelector("input[type=file]")!, {
      target: { files },
    });
    expect(
      await screen.findByText(/This tool accepts one file at a time/),
    ).toBeInTheDocument();
    expect(ready).not.toHaveBeenCalled();
    expect(screen.queryByText("1 file ready")).not.toBeInTheDocument();
  });
});
