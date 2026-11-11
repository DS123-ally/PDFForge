import type { TextPosition } from "@/lib/pdf/edit-pdf";
import type { PrivacySanitizeOptions } from "@/lib/pdf/privacy-sanitize";
import { minPasswordLength } from "@/lib/pdf/password-pdf";
import type { RecipeStep } from "@/lib/recipes/recipe";

const fieldClass =
  "mt-2 min-h-11 w-full min-w-0 max-w-full rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-red-600 focus:ring-2 focus:ring-red-100";

const positions: TextPosition[] = [
  "center",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
];

export function RecipeStepFields({
  fieldErrorId,
  onChange,
  step,
}: {
  fieldErrorId?: string;
  onChange: (step: RecipeStep) => void;
  step: RecipeStep;
}) {
  if (step.type === "merge-pdf") {
    return (
      <p className="mt-3 text-sm leading-6 text-zinc-600">
        Combines every selected PDF in list order. Use this as the first step
        when more than one file is dropped.
      </p>
    );
  }

  if (step.type === "rotate-pdf") {
    return (
      <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-4">
        <label className="block min-w-0 text-sm font-medium">
          Degrees
          <select
            className={fieldClass}
            onChange={(event) =>
              onChange({ ...step, degrees: Number(event.target.value) })
            }
            value={step.degrees}
          >
            <option value={90}>90</option>
            <option value={180}>180</option>
            <option value={270}>270</option>
          </select>
        </label>
        <label className="block min-w-0 text-sm font-medium">
          Pages
          <input
            aria-describedby={fieldErrorId}
            aria-invalid={fieldErrorId ? true : undefined}
            className={fieldClass}
            onChange={(event) =>
              onChange({ ...step, ranges: event.target.value })
            }
            placeholder="All pages, or 1-3, 5"
            type="text"
            value={step.ranges}
          />
        </label>
      </div>
    );
  }

  if (step.type === "add-watermark") {
    return (
      <div className="mt-3 grid gap-3">
        <label className="block min-w-0 text-sm font-medium">
          Watermark text
          <input
            className={fieldClass}
            onChange={(event) =>
              onChange({ ...step, text: event.target.value })
            }
            type="text"
            value={step.text}
          />
        </label>
        <PositionField
          onChange={(position) => onChange({ ...step, position })}
          value={step.position}
        />
        <label className="block min-w-0 text-sm font-medium">
          Opacity: {Math.round(step.opacity * 100)}%
          <input
            className="mt-3 w-full accent-red-600"
            max={1}
            min={0.05}
            onChange={(event) =>
              onChange({ ...step, opacity: Number(event.target.value) })
            }
            step={0.05}
            type="range"
            value={step.opacity}
          />
        </label>
      </div>
    );
  }

  if (step.type === "add-page-numbers") {
    return (
      <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-4">
        <PositionField
          onChange={(position) => onChange({ ...step, position })}
          value={step.position}
        />
        <label className="block min-w-0 text-sm font-medium">
          Format
          <select
            className={fieldClass}
            onChange={(event) =>
              onChange({
                ...step,
                format: event.target.value as "page" | "page-of-total",
              })
            }
            value={step.format}
          >
            <option value="page-of-total">Page of total</option>
            <option value="page">Page only</option>
          </select>
        </label>
      </div>
    );
  }

  if (step.type === "add-headers-footers") {
    return (
      <div className="mt-3 grid gap-3">
        <label className="block min-w-0 text-sm font-medium">
          Header
          <input
            className={fieldClass}
            onChange={(event) =>
              onChange({ ...step, headerText: event.target.value })
            }
            type="text"
            value={step.headerText}
          />
        </label>
        <label className="block min-w-0 text-sm font-medium">
          Footer
          <input
            className={fieldClass}
            onChange={(event) =>
              onChange({ ...step, footerText: event.target.value })
            }
            type="text"
            value={step.footerText}
          />
        </label>
      </div>
    );
  }

  if (step.type === "remove-metadata" || step.type === "flatten-pdf") {
    return (
      <p className="mt-3 text-sm leading-6 text-zinc-600">
        {step.type === "remove-metadata"
          ? "Clears common document properties. Visible page content is not removed."
          : "Burns AcroForm fields into the page. Put this before password protect."}
      </p>
    );
  }

  if (step.type === "scan-redact-pii") {
    return (
      <div className="mt-3 space-y-2 text-sm leading-6 text-zinc-600">
        <p>
          Scans the text layer for identifiers, contact details, payment data,
          URLs, and date-of-birth patterns, then rasterizes confirmed hits.
        </p>
        <label className="flex min-h-11 items-center gap-3 font-medium text-zinc-950">
          <input
            checked={step.confirmAllMatches}
            className="size-4 shrink-0 accent-red-600"
            onChange={(event) =>
              onChange({ ...step, confirmAllMatches: event.target.checked })
            }
            type="checkbox"
          />
          Confirm every scanner hit
        </label>
        <label className="flex min-h-11 items-center gap-3 font-medium text-zinc-950">
          <input
            checked={step.includeHiddenTextPages}
            className="size-4 shrink-0 accent-red-600"
            onChange={(event) =>
              onChange({
                ...step,
                includeHiddenTextPages: event.target.checked,
              })
            }
            type="checkbox"
          />
          Rasterize pages with hidden or invisible text
        </label>
      </div>
    );
  }

  if (step.type === "sanitize-pdf") {
    return (
      <ul className="mt-3 space-y-2">
        {(
          [
            ["stripMetadata", "Strip metadata"],
            ["dropAttachments", "Drop attachments"],
            ["dropJavascript", "Drop JavaScript"],
            ["stripFormValues", "Clear form values"],
            ["flattenForms", "Flatten forms"],
            ["stripImageExif", "Strip JPEG EXIF"],
          ] as Array<[keyof PrivacySanitizeOptions, string]>
        ).map(([key, label]) => (
          <li key={key}>
            <label className="flex min-h-11 items-center gap-3 text-sm leading-6 font-medium">
              <input
                checked={step.sanitize[key]}
                className="size-4 shrink-0 accent-red-600"
                onChange={(event) =>
                  onChange({
                    ...step,
                    sanitize: {
                      ...step.sanitize,
                      [key]: event.target.checked,
                    },
                  })
                }
                type="checkbox"
              />
              {label}
            </label>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <label className="mt-4 block min-w-0 text-sm font-medium">
      Password (never saved)
      <input
        aria-describedby={fieldErrorId}
        aria-invalid={fieldErrorId ? true : undefined}
        autoComplete="new-password"
        className={fieldClass}
        minLength={minPasswordLength}
        onChange={(event) =>
          onChange({ ...step, password: event.target.value })
        }
        placeholder={`At least ${minPasswordLength} characters`}
        required
        type="password"
        value={step.password ?? ""}
      />
    </label>
  );
}

function PositionField({
  onChange,
  value,
}: {
  onChange: (value: TextPosition) => void;
  value: TextPosition;
}) {
  return (
    <label className="block min-w-0 text-sm font-medium">
      Position
      <select
        className={fieldClass}
        onChange={(event) => onChange(event.target.value as TextPosition)}
        value={value}
      >
        {positions.map((position) => (
          <option key={position} value={position}>
            {position.replace("-", " ")}
          </option>
        ))}
      </select>
    </label>
  );
}
