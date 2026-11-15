"use client";
import { useEffect, useRef, useState } from "react";
export function FormFontPicker({
  onChange,
  disabled = false,
}: {
  onChange: (font: Uint8Array | undefined) => void;
  disabled?: boolean;
}) {
  const [error, setError] = useState("");
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  return (
    <div className="space-y-2 text-sm">
      <p>
        Latin, Greek, Cyrillic, and Hindi text use embedded fonts. For another
        language, choose a font that covers your text.
      </p>
      <label className="block font-semibold">
        Language font (optional TTF or OTF)
        <input
          type="file"
          accept=".ttf,.otf"
          disabled={disabled}
          className="mt-1 block w-full text-sm"
          onChange={async (event) => {
            const current = ++generation.current;
            const file = event.target.files?.[0];
            setError("");
            onChange(undefined);
            if (!file) return;
            if (file.size > 25 * 1024 * 1024) {
              setError("Choose a font smaller than 25 MB.");
              event.target.value = "";
              return;
            }
            try {
              const bytes = new Uint8Array(await file.arrayBuffer());
              if (current === generation.current) onChange(bytes);
            } catch {
              setError("This font file could not be read.");
            }
          }}
        />
      </label>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
