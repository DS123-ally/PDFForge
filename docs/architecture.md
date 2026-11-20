# PDFForge architecture and delivery plan

Status: Phase 0 decision record  
Date: 2026-09-11  
Scope: architecture and planning only; no product features are implemented

## 1. Executive summary

PDFForge will be a static-first Next.js application whose interface is served by ordinary web hosting while every document operation runs in the browser. The trusted processing boundary is the user's tab and dedicated Web Workers. There is no document API, account system, database, or server-side PDF processing.

The repository is a minimal Create Next App project. It is an appropriate base, but it lacks the target folder structure, tests, worker wiring, CI, product metadata, and error boundaries. Those belong to Phase 1. Existing uncommitted dependency changes are preserved.

Merge PDF remains the first production feature because it exercises validation, corrupt/encrypted input handling, worker orchestration, progress, cancellation, ordering, downloads, cleanup, accessibility, and privacy verification.

## 2. Repository assessment

| Area            | Current state                                                     | Decision                                                              |
| --------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------- |
| Repository      | Git repository on `main`, one initial commit                      | Preserve user changes; never reset them                               |
| Framework       | Next.js 16.3.4 App Router, React 19.2.8                           | Keep App Router; static marketing routes and client-side tool islands |
| Language        | TypeScript 5 strict mode; `@/*` maps to repository root           | Keep strict mode; move alias to `src/*` in Phase 1                    |
| Styling         | Tailwind CSS 4 through PostCSS                                    | Keep; translate Figma values into CSS variables/theme tokens          |
| Package manager | `package-lock.json`                                               | npm is authoritative                                                  |
| PDF libraries   | `pdfjs-dist`, `pdf-lib`, JSZip                                    | Suitable for viewing and common edits, but not all security features  |
| UI libraries    | Lucide, clsx, tailwind-merge                                      | Small and appropriate                                                 |
| Tests and CI    | Vitest, Testing Library, Playwright, Prettier, and GitHub Actions | Foundation checks run locally and in CI                               |
| Application     | Minimal PDFForge page; external Google font import removed        | No PDF functionality exists; use local/system assets only             |
| Workstation     | Node v24.14.0 and npm 11.17.0                                     | Supported development environment                                     |

`package.json` and `package-lock.json` were modified before Phase 0 to add the intended runtime packages. This phase does not modify or revert them.

## 3. Figma and product assessment

The confirmed public name is **PDFForge**. The current Figma file and visible logo use **PDFLocal** as placeholder copy. Phase 2 must preserve the visual system while replacing all PDFLocal labels and brand marks with PDFForge.

The reviewed prototype contains seven frames:

1. Desktop homepage.
2. Alternate desktop homepage/upload treatment.
3. Mobile homepage with privacy statement, upload zone, and tools.
4. Desktop Merge PDF configuration with populated files.
5. Mobile Merge PDF configuration with uploader and file cards.
6. Merge processing state with progress and privacy reassurance.
7. UI-system reference covering palette and typography.

Visible design direction:

- White canvas, black typography, and a strong red action color.
- Compact logo, simple header, and mobile hamburger navigation.
- Large bold sans-serif headings and restrained supporting text.
- Red dashed upload zones, soft red icon surfaces, rounded cards, and gray borders.
- Privacy messaging beside upload and processing actions.
- Deliberate desktop and mobile layouts rather than a scaled desktop canvas.

The prototype does not show every Phase 2 route or all empty, error, success, modal, toast, disabled, hover, and focus states. Missing states must extend the component-library language and receive design review.

### Major pages

- `/`: homepage and featured tools.
- `/tools`: searchable and filterable tool directory.
- `/tools/[tool]`: shared shell created only for implemented tools.
- `/privacy`: local-processing and retention policy.
- `/about`: purpose, limitations, and browser support.
- `not-found`: accessible 404.
- `/offline`: added only with the later service worker.

### Reusable component groups

- Layout: header, desktop/mobile navigation, footer, skip link, container.
- Discovery: search, category filters, tool card, related tools.
- Intake: drop zone, picker, privacy notice, file list/row, validation summary.
- PDF display: page canvas, thumbnail, virtualized grid, selection, zoom.
- Workflow: settings, progress, cancellation, status, result, mobile action bar.
- Feedback: modal, toast/live region, empty/error states, error boundaries.
- Primitives: buttons, inputs, selects, checkbox, slider, card, badge, tooltip.

## 4. Proposed folder structure

```text
src/
├── app/
│   ├── (marketing)/
│   ├── tools/[tool]/
│   ├── offline/
│   ├── error.tsx
│   ├── global-error.tsx
│   ├── layout.tsx
│   └── not-found.tsx
├── components/
│   ├── layout/
│   ├── pdf/
│   ├── tools/
│   └── ui/
├── config/
├── hooks/
├── lib/
│   ├── files/
│   ├── pdf/
│   ├── privacy/
│   ├── validation/
│   └── workers/
├── types/
└── workers/
    └── pdf-processing.worker.ts
public/
├── icons/
└── vendor/pdfjs/
tests/
├── unit/
├── integration/
├── e2e/
└── fixtures/
docs/
scripts/
└── copy-pdfjs-worker.mjs
```

Rules:

- UI components never manipulate PDF bytes directly.
- `lib/files` owns `File` validation, naming, object URLs, and downloads.
- `lib/pdf` contains deterministic document operations that can run in a worker.
- `lib/workers` is the typed client bridge; `workers` contains entry points.
- PDF libraries load lazily on tool routes, never in the homepage bundle.
- Typed tool configuration controls navigation, metadata, and indexing so unfinished tools remain private.

## 5. Browser-processing architecture

```text
File objects
  -> validation and temporary registry in the tab
  -> PDF.js rendering worker -> canvases/thumbnails
  -> processing worker -> pdf-lib/JSZip -> transferable ArrayBuffer
  -> Blob/object URL -> user download
  -> revoke URL, terminate/idle worker, release references
```

### PDF.js worker

Self-host the exact `pdf.worker.min.mjs` included with the pinned `pdfjs-dist` version. A build script will copy it to `public/vendor/pdfjs/pdf.worker.min.mjs`; the client will set `GlobalWorkerOptions.workerSrc` to that same-origin path. This avoids a CDN, supports a strict Content Security Policy, prevents library/worker drift, and is predictable across development and production.

The copy step must fail if its source is missing, and CI must verify the output. PDF.js's fake-worker fallback is not acceptable in production.

### Processing worker

Use a separate module Web Worker for mutations and ZIP creation. Its discriminated message protocol includes operation ID, operation type, serializable input, progress, success, cancellation, and sanitized error variants. Transfer `ArrayBuffer` ownership instead of cloning large buffers.

Cancellation is cooperative. Loops check an abort flag between pages/files. A single non-interruptible library call may only support cancellation after its current step; the UI must describe that accurately.

### Storage and lifecycle

- Default to memory: `File`, `ArrayBuffer`, `Blob`, and tracked object URLs.
- Use IndexedDB only for an approved temporary-recovery feature with expiry and cleanup tests.
- Never store file content, passwords, extracted text, or document metadata in `localStorage`.
- Private Recipes may write **opt-in step settings only** to `forge.private-recipes.v1`. Passwords and PDF bytes are stripped before write.
- Revoke object URLs on replacement, completion, cancellation, route exit, and unmount.
- Promise reference release and browser-record deletion, not impossible guarantees about immediate JavaScript heap erasure.

### Network boundary

The app may fetch only versioned application assets, navigation documents, update metadata, and privacy-safe monitoring endpoints. Processing modules must not call `fetch`, XHR, `sendBeacon`, WebSocket, or third-party SDKs. An end-to-end test will intercept every request during tool use and fail if URLs, headers, or bodies contain document-derived values.

## 6. Dependencies and reasons

### Present and retained

| Dependency            | Purpose                                               | Constraint                                     |
| --------------------- | ----------------------------------------------------- | ---------------------------------------------- |
| Next.js / React       | Routing and UI                                        | Keep document logic in lazy client boundaries  |
| TypeScript            | Typed contracts and worker messages                   | Strict mode stays enabled                      |
| Tailwind CSS          | Figma-derived tokens and responsive layout            | Use semantic reusable components               |
| `pdfjs-dist`          | Parse, inspect, render, page count, password prompts  | Self-host matching worker; no CDN              |
| `pdf-lib`             | Merge, split, copy, rotate, metadata, overlays, forms | Does not cover every encryption/redaction need |
| JSZip                 | Multi-output ZIP creation                             | Run large jobs in a worker                     |
| Lucide React          | Accessible interface icons                            | Prefer supplied Figma icons when present       |
| clsx + tailwind-merge | Component class composition                           | Centralize through `cn()`                      |

### Added in Phase 1

- Vitest, jsdom, Testing Library, and user-event for unit/component tests.
- Playwright for cross-browser end-to-end and privacy network assertions.
- Prettier and its Tailwind plugin for deterministic formatting.

Avoid a state library until reducers/context prove inadequate. Do not add upload, authentication, ORM, database, or telemetry packages.

## 7. Supported browsers

Tier 1:

- Latest and previous stable Chrome and Edge on desktop.
- Latest and previous stable Firefox on desktop.
- Latest stable Safari on macOS and iOS.
- Latest stable Chrome on Android.

Best-effort compatibility floor: Chromium 120, Firefox 121, and Safari/iOS 17.4. Gate tools through capability checks for module workers, transferable buffers, Canvas, Blob URLs, File APIs, IndexedDB, and WebAssembly where used. Unsupported browsers receive a clear message before file selection.

Mobile support means accessible layout and safe processing, not equal memory capacity. Touch targets are at least 44 by 44 CSS pixels, and every drag interaction has button and keyboard alternatives.

## 8. Recommended capacity limits

These are soft recommendations. Compressed PDFs can expand several times in memory, and page complexity matters more than bytes.

| Device         | Per file |  Batch |      Page warning |
| -------------- | -------: | -----: | ----------------: |
| Desktop/laptop |   250 MB | 500 MB | Above 1,000 pages |
| Tablet         |   125 MB | 250 MB |   Above 600 pages |
| Phone          |    75 MB | 150 MB |   Above 300 pages |

Estimate peak use from input bytes, decoded canvases, output duplication, and ZIP buffers. Warn when an operation may exceed 25% of reported device memory, when that signal exists, but never rely on it. Render only visible pages, cap concurrent renders, and lower preview resolution before rejecting a document.

## 9. Capability and limitation review

| Feature                               | Browser-only status                                              | Decision                                |
| ------------------------------------- | ---------------------------------------------------------------- | --------------------------------------- |
| View, thumbnails, page count          | Reliable with PDF.js                                             | Shipped                                 |
| Merge, split, reorder, rotate         | Reliable for ordinary PDFs with pdf-lib                          | Shipped                                 |
| Images to PDF                         | Reliable with explicit layout rules                              | Shipped                                 |
| PDF to PNG/JPG                        | Reliable by rasterizing; memory-heavy at high resolution         | Shipped with warnings                   |
| Text extraction                       | Text layer plus optional on-device English OCR for empty pages   | Shipped                                 |
| Metadata view/removal                 | Basic fields plus Privacy Inspector for extra leak paths         | Shipped                                 |
| Watermark, numbering, headers/footers | Feasible as new page content                                     | Shipped                                 |
| Password-protect output               | AES-256 via pdf-lib-encrypt, verified locally                    | Shipped                                 |
| Unlock and resave encrypted PDFs      | AES-256 rewrite; some AES-128 files rasterize                    | Shipped with raster fallback            |
| True redaction                        | Rasterize selected regions; recovery tests required              | Shipped                                 |
| Flatten forms/annotations             | Basic AcroForms via pdf-lib; XFA/appearances vary                | Limited, shipped                        |
| Strong compression                    | Needs codecs and heuristics beyond current stack                 | Excluded                                |
| Office conversions                    | Local .docx/.xlsx/.pptx/.html from text layer, OCR, and pictures | Shipped; not desktop-publisher fidelity |

Warn that nearly any mutation invalidates digital signatures. Linearization, tagged accessibility structure, complex forms, attachments, JavaScript actions, and uncommon color spaces may not survive every rewrite. Never promise preservation without fixture evidence.

## 10. Privacy threat model

### Protected assets

Document bytes, filenames, extracted text, metadata, passwords, thumbnails, rendered canvases, output files, operation history, and document-derived errors.

### Trust boundaries

- Trusted for document data: current same-origin tab, dedicated workers, browser-managed temporary memory/storage.
- Not trusted for document data: hosting server, analytics, monitoring, CDNs, third-party scripts, other origins, and application logs.

### Threats and controls

| Threat                                   | Control                                                                     |
| ---------------------------------------- | --------------------------------------------------------------------------- |
| Accidental upload or telemetry capture   | No upload API; network-deny tests; CSP; allowlisted monitoring schema       |
| Filename/text/password leakage           | Sanitized error codes; never log file objects or raw document errors        |
| XSS reading in-memory files              | Strict CSP, React escaping, no unsafe HTML, dependency review               |
| Stale object URLs or IndexedDB data      | Central lifecycle manager, expiry manifest, startup/route cleanup tests     |
| Malicious PDFs causing denial of service | Limits, worker isolation, timeouts, cancellation, bounded rendering         |
| Decompression or ZIP amplification       | Entry, page, and expanded-size limits with progressive abort                |
| Unsafe download names                    | Normalize Unicode; remove paths/control characters; force safe extensions   |
| Password retention                       | Keep only in local operation scope; never persist/log; release on exit      |
| Service worker caching private data      | Explicit app-shell allowlist; deny document/blob/generated-response caching |
| Supply-chain compromise                  | Lockfile, minimal packages, audits, pinned PDF.js worker, reproducible CI   |
| Misleading privacy language              | E2E network inspection and claims reviewed against actual behavior          |

The browser, OS, installed extensions, and chosen download location are outside PDFForge's control and must be stated honestly in the privacy policy.

## 11. MVP scope

MVP includes:

- Responsive homepage, tools directory, privacy/about pages, shared tool shell, and accessible feedback states.
- Local intake, validation, cleanup, downloads, worker protocol, viewer, thumbnails, zoom, and page selection.
- Production-ready Merge PDF.
- Split PDF, Organize PDF, Images to PDF, and PDF to Images after Merge is stable.
- Cross-browser tests, network privacy tests, dependency review, CSP/security headers, and release documentation.

Not MVP: strong compression, accounts, cloud storage, collaboration, AI, or unreviewed analytics.

## 12. Technical risks

1. **Memory amplification:** parsing, canvases, copied buffers, and ZIP creation can exceed mobile memory. Use transferables, virtualization, concurrency limits, adaptive previews, and warnings.
2. **PDF fidelity:** rewrites can alter forms, signatures, annotations, tags, and unusual resources. Maintain a representative fixture matrix.
3. **Worker packaging:** PDF.js and worker versions must match. Copy and verify the exact pinned asset in CI.
4. **Cancellation granularity:** some library calls cannot be interrupted. Describe semantics and terminate isolated workers only when safe.
5. **Security overclaiming:** current libraries do not justify strong encryption or redaction claims. Require research and destructive recovery tests.
6. **Safari/mobile variance:** memory and performance APIs vary. Use feature detection and conservative fallbacks.
7. **Prototype coverage:** several routes/states are absent. Extend the design language only with review.
8. **Toolchain health:** npm reports an unapproved optional `unrs-resolver` postinstall. Current lint, tests, and builds pass; review future install-script requests rather than enabling them broadly.
9. **Future privacy regressions:** service workers, monitoring, and third-party assets require strict allowlists and network tests.

## 13. Phase-by-phase execution plan

| Phase | Outcome                                                 | Exit gate                                                       |
| ----: | ------------------------------------------------------- | --------------------------------------------------------------- |
|     0 | Repository, design, architecture, privacy, scope, risks | Documentation reviewed and approved                             |
|     1 | Next/TS/Tailwind foundation, tests, CI, structure       | Lint, types, tests, build pass; no auth/database                |
|     2 | PDFForge static UI and design system                    | Desktop/mobile visual review; keyboard and accessibility checks |
|     3 | Shared local file pipeline                              | Validation/naming tests; cleanup; no document network traffic   |
|     4 | PDF.js viewer and thumbnails                            | Large/mixed fixtures; lazy render and cleanup verified          |
|     5 | Typed processing-worker infrastructure                  | Responsive UI, progress/error/cancel, worker cleanup            |
|     6 | Merge PDF                                               | Ordering, output, privacy, unit, and E2E tests pass             |
|     7 | Split and Organize                                      | Range/reorder/rotation/delete/ZIP tests pass                    |
|     8 | Image conversions                                       | Orientation/transparency/quality/memory fixtures pass           |
|     9 | Supported editing/privacy tools                         | Preview and output verification per tool                        |
|    10 | Researched security tools only                          | Security claims proven by dedicated recovery tests              |
|    11 | Performance and PWA                                     | Targets met; cache allowlist and offline tests pass             |
|    12 | Privacy/security audit                                  | Network, CSP, storage, logging, dependencies cleared            |
|    13 | SEO for completed tools                                 | Unique metadata, valid structured data, accurate sitemap        |
|    14 | Cross-browser release                                   | Full suite, staging acceptance, production/rollback runbooks    |

Each phase stops for approval. Unfinished tools remain absent from public navigation, metadata, sitemap, and structured data.

## 14. Phase 1 outcome and Phase 2 prerequisites

Phase 1 delivered the `src` structure, metadata/favicon support, environment validation, `cn()`, privacy-safe error boundaries, formatting, Vitest, Playwright, and GitHub Actions CI. Lint, type checking, unit tests, production build, and Chromium/Firefox/WebKit smoke tests pass.

Before Phase 2:

1. Approve Phase 2 explicitly.
2. Use PDFForge for every public label while retaining the Figma layout language.
3. Resolve visual states not represented in the seven-frame prototype during design-system implementation.
4. Select the eventual deployment target before later security headers are finalized; this does not authorize deployment.

No PDF processing, upload behavior, authentication, database, or deployment was added in Phase 1.

## 15. Phase 6 outcome

Merge PDF is the first complete production tool. Users can add multiple local PDFs, see name/size/page count, reorder with drag-and-drop and keyboard controls, merge in a Web Worker, download the result, and clear temporary data with Process another.

Exit checks for this phase: unit tests for merge order, mixed page sizes, and encrypted input; Playwright coverage for merge, reorder, password rejection, session reset, and no document POST/body traffic.

Known limitations that remain: pdf-lib rewrites can drop signatures and some annotations, cancellation is cooperative between files/pages, and some encrypted PDFs still need Unlock PDF (including a raster fallback) rather than merging locked.

## 16. Phase 7 outcome

Split PDF and Organize PDF now use the same local intake, preview, worker, and download boundaries as Merge PDF.

Split PDF supports extracting selected pages into one PDF, splitting explicit non-overlapping ranges into a ZIP, and splitting every page into separate ZIP entries. Page-range parsing rejects empty, malformed, out-of-bounds, and overlapping input before output is created.

Organize PDF supports a thumbnail grid, page selection and multi-selection, drag-and-drop and keyboard reordering, individual and bulk rotation, deletion, undo for destructive/reordering changes, and saving the resulting PDF locally.

Exit checks for this phase: unit tests for page-range parsing, Split PDF ZIP/PDF outputs, Organize PDF reorder/delete/rotation, and Playwright coverage for Split PDF and Organize PDF downloads with local network inspection.

Known limitations that remain in later phases: very large split ZIPs may still be memory-heavy, undo is session-local and not persisted, thumbnails render in the current tab while document mutations run in the worker, and pdf-lib output may not preserve all advanced PDF structures such as signatures, tags, complex forms, and uncommon annotations.

## 17. Phase 8 outcome

Images to PDF and PDF to Images now complete the initial conversion phase without adding a backend or storage layer.

Images to PDF accepts JPG, JPEG, and PNG files through the shared uploader, preserves user-selected file order, supports A4, Letter, and original image-sized pages, portrait and landscape orientation, margin controls, and fit/fill/original placement. Image embedding runs in the existing module Web Worker through pdf-lib.

PDF to Images accepts one PDF, supports all pages or validated custom page ranges, PNG and JPG output, resolution and JPG quality controls, individual downloads, ZIP download, and warnings for high-resolution multi-page exports. PDF parsing uses PDF.js and image export uses same-origin browser canvas APIs in the current tab because canvas serialization is browser-managed.

Exit checks for this phase: unit tests for image placement and image-to-PDF output, plus Playwright coverage for image-to-PDF PDF downloads and PDF-to-images ZIP downloads across Chromium, Firefox, and WebKit.

Known limitations that remain: PDF-to-images raster export can consume significant memory at high resolution, browser canvas encoders determine exact JPG quality, and image color profiles depend on browser decoding. PDF to Word/Excel/PowerPoint/HTML reconstructs text, optional OCR, and optional page pictures; they do not match a desktop publisher.

## 18. Phase 9 outcome

Editing and privacy tools now complete the non-security editing phase without adding accounts, a backend, document storage, or telemetry.

Rotate PDF supports all pages or validated custom ranges and saves page rotations through the shared worker. Add Watermark supports text, opacity, position, and rotation. Add Page Numbers supports position, starting number, and page-only or page-of-total formats. Add Headers and Footers applies repeated text to every page.

Remove Metadata clears common pdf-lib metadata fields and sets neutral PDFForge creator/producer fields. View Metadata reads common fields locally without producing an output file. Extract Text reads the selectable text layer through PDF.js and, when a page has no text, can run on-device English OCR. Scan Document remains the dedicated camera/OCR path for paper photos.

Exit checks for this phase: unit tests for rotation, metadata cleaning, and text-overlay output; Playwright coverage for Rotate PDF, Remove Metadata, View Metadata, and Extract Text across supported browser projects.

Known limitations that remain: metadata cleaning does not remove visible content or guarantee every hidden/custom object is gone, on-device OCR is English-only and varies with image quality, visual overlays can invalidate digital signatures, and watermarks/page text are ordinary PDF content rather than security controls.

## 19. Phase 10 outcome

Security tools are implemented only where library behaviour can be verified locally.

Password Protect PDF encrypts saved PDFs with `pdf-lib-encrypt` using AES-256 (`/V5 /R6 /AESV3`). Unlock PDF accepts encrypted uploads, validates the supplied password, and writes an unlocked copy. AES-128 and some object-stream-protected files cannot be unlocked as vector documents; the UI offers an image-based rebuild instead. Passwords are kept in operation scope, sent only to the local worker, and are not logged.

Redact PDF rasterizes pages that contain selected regions and fills those regions black. Unit tests cover coordinate conversion; end-to-end tests confirm redacted tokens are absent from the output text layer. Drawing a rectangle without rasterizing is not used.

Flatten PDF burns AcroForm fields through pdf-lib `form.flatten()`. Remaining markup annotations are not claimed as fully flattened.

Exit checks: unit tests for AES-256 protect/unlock, wrong-password rejection, form flattening, and redaction coordinates; Playwright coverage for protect/unlock, redaction recovery, and flatten.

Known limitations: AES-128/object-stream unlock may require rasterization; raster unlock and redaction discard selectable text on rebuilt pages; flatten does not guarantee every annotation appearance; encryption is not redaction.

## 20. Phase 11 outcome

Performance and PWA work keep processing in the browser while reducing startup cost and adding an installable app shell.

Tool workspaces load through `next/dynamic`, the homepage file picker is code-split, PDF.js remains lazily imported, and visible thumbnails render through an IntersectionObserver plus a concurrency queue. The PDF worker is reused between non-password jobs and terminated after protect/unlock, cancel, error, or leaving the tool.

A production service worker precaches the application shell (`/`, `/tools`, `/offline`, `/privacy`, `/about`, icons, and static Next assets). It uses network-first navigation with an `/offline` fallback. Uploaded documents, generated PDFs/ZIPs, blob URLs, extracted text, passwords, and `application/pdf` responses are excluded from cache. An update banner asks the user to reload when a new worker is waiting.

Exit checks: unit tests for cache policy, large-file memory warnings, and worker reuse; Playwright coverage for service-worker registration and offline shell reload.

Known limitations that remain in later phases: Lighthouse scores vary by host and throttling; first-visit tool pages still need a network fetch before they can run offline; password tools terminate the worker instead of reusing it; service workers are registered in production only.

## 21. Phase 12 outcome

The privacy audit matches product behaviour to the threat model.

Security headers and a nonce-based Content-Security-Policy are applied on every HTML request. Tool workspaces load at `/workspace` with the tool slug in the URL hash so hosts do not receive the selected tool name. Temporary object URLs and PDF workers are registered for cleanup on page hide and before unload. An extension guard warns if `chrome-extension:` or similar resources appear in the page. The privacy policy matches this behaviour.

Exit checks: unit tests for nonce CSP, hash tool URLs, extension-scheme detection, cache deny rules, and cleanup registration; Playwright coverage for privacy copy, nonce headers, same-origin network use during merge, and absence of document IndexedDB/localStorage keys; `npm audit --audit-level=high` in CI.

Residual risk: `style-src` still allows `'unsafe-inline'`; isolated-world extension scripts can run without extension URLs in the DOM; indexed `/tools/[slug]` URLs appear in host logs. The full findings are in `docs/privacy-audit.md`.

## 22. Phase 13 outcome

Each completed tool has a unique public page at `/tools/[slug]` with one H1, the working tool above the copy, explanation, steps, FAQs, related tools, Open Graph tags, and FAQ/breadcrumb/WebApplication JSON-LD.

`sitemap.xml` lists Home, All tools, Privacy, About, and completed tool routes only. `/workspace`, `/offline`, and `/tools/merge-pdf/states` are noindex and omitted from the sitemap. `/workspace#slug` remains a privacy alternative that does not send the tool name to the host.

Exit checks: unique titles and descriptions in unit tests; Playwright coverage for Merge PDF metadata, JSON-LD, sitemap, and robots.

Known limitations: canonical tool URLs are visible to the host and search engines; hash workspace pages are not indexed; JSON-LD is injected as a nonce-bearing `application/ld+json` script.

## 23. Phase 14 outcome

Release packaging treats PDFForge as a Node 24 Next.js server (`npm run build` then `npm start`). `NEXT_PUBLIC_SITE_URL` is the public origin for canonical URLs and the sitemap. CSP nonces in `src/proxy.ts` rule out static HTML export.

Host HTTPS should add HSTS. The app still omits CSP `upgrade-insecure-requests` so HTTP/local Safari can load scripts. Rollback is a previous git revision plus an uncached `/sw.js`. Staging steps are in `docs/acceptance.md`; production steps are in `docs/release.md`.

Exit checks: unit tests for supported Playwright engines and HTTPS site URLs; `npm run release:check` in CI; Playwright coverage that `/about` lists Chromium, Firefox, and WebKit.

Known limitations: this phase does not pick a commercial host; Lighthouse scores still vary by network; WebKit offline service-worker reload remains skipped on Windows Playwright.

## 24. Privacy Inspector

Privacy Inspector (`/tools/privacy-inspector`) is a local scan-then-sanitize tool. The scan reports standard and XMP metadata, attachments, JavaScript actions, form values, incremental `%%EOF` leftovers, hidden/off-page text-layer items, and best-effort image EXIF. Sanitize uses an explicit checklist and always rewrites a new file. The UI states that this reduces leak surface and does not prove emptiness.

Privacy Risk Scanner finds identifiers such as Aadhaar, PAN, cards, and emails, then can rasterize confirmed hits. Document Integrity hashes files locally. Private Recipes chains supported steps in one workspace.

## 25. Local Office and HTML conversion

Word, Excel and PowerPoint to PDF use a dedicated LibreOffice WebAssembly worker per job. Its first use fetches about 80 MB of versioned, same-origin assets. The browser needs HTTPS or localhost, cross-origin isolation, shared memory and gzip decompression. Cancellation and completion terminate the worker and its in-memory document. A user can add local font faces, preview every page and explicitly choose lightweight conversion on a smaller device. Missing fonts and differences between Office and LibreOffice can change pagination or appearance.

The install script packages the pinned renderer from npm and substitutes two static Emscripten bindings so workers can run under the production CSP. LibreOfficeKit uses its synchronous event loop on the dedicated worker with a preallocated thread pool for print operations. The optional Office offline package uses the same build manifest and integrity checks as English OCR. When updating the renderer, review the loader changes and bump the asset version or revision in the build config, service worker and diagnostic allowlist.

The pinned WebAssembly module declares 1 GiB of initial shared linear memory. The compressed download size measures network transfer. Available memory and the browser’s allocation limits also determine whether a device can perform a layout conversion.

PDF to Word, Excel, PowerPoint, and HTML run entirely in the tab. They read the PDF.js text layer, optionally OCR pages with no selectable text using the same on-device English engine as Scan Document, and can embed page rasters. The packages are Office Open XML or a self-contained HTML file built with JSZip. Layout, fonts, and vector art are not reconstructed at desktop-publisher fidelity.

## 26. Feature enhancements

Shipped after the original Merge-first plan, still in-browser only:

- Privacy Inspector and Privacy Risk Scanner (including India-centric identifiers and optional raster redaction).
- Local PDF → Word / Excel / PowerPoint / HTML, with OCR on empty text pages.
- Scan Document, Private Recipes, Document Integrity.
- Crop PDF: page boxes or JPEG pictures of the selected box.
- Production serving: Docker/nginx asset cache, `/health`, Vercel (`standalone` skipped on Vercel).

Planned enhancements that preserve the privacy boundary: better OOXML layout fidelity, more OCR languages, less rasterization on redact/unlock, first-visit offline tool chunks, tighter CSP `style-src`. Do not add upload APIs or third-party processing CDNs. Product-facing summary: [`README.md`](../README.md#feature-enhancements).
