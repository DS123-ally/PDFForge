# PDFForge

PDFForge is a browser-based PDF and document workspace for preparing files to share. Its server serves the website, static assets, and a health endpoint. Document reading, conversion, editing, OCR, checks, and download creation run in the visitor's browser. The app has no document-upload or conversion API, account service, or application database.

The current catalog contains **37 tools** across Organize, Edit, Convert, Privacy, Security, and Business. Tools are available as individual pages and through a noindex workspace. This README describes the implemented application; [docs/architecture.md](docs/architecture.md) is an earlier planning record.

## Quick start

Use Node.js **24** (see [`.nvmrc`](.nvmrc)); the package requires Node.js 22.13 or newer. npm and the committed lockfile are used for installation.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). `npm ci` runs the postinstall script that copies the English OCR worker, WASM, and language data into `public/ocr`. Copy [`.env.example`](.env.example) to `.env` only when you need to set the public canonical origin:

```text
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

This variable is used for canonical URLs and the sitemap. On Vercel, the app can derive an origin from Vercel environment variables. It is not a document-processing endpoint.

## How the application works

```mermaid
flowchart LR
  subgraph Host["Web host (Next.js / nginx / Vercel)"]
    Routes["Pages, static JS/CSS, fonts, OCR assets"]
    Health["GET /health"]
  end
  subgraph Browser["Visitor's browser"]
    UI["React tool workspace"]
    Intake["File validation and preview"]
    Main["Direct in-tab operations"]
    Worker["PDF processing Web Worker"]
    PDFJS["PDF.js rendering worker"]
    OCR["Tesseract worker (optional)"]
    Results["Checks, Blob URL, local download"]
    Settings["Opt-in recipe settings"]
  end
  Routes --> UI
  UI --> Intake
  Intake --> Main
  Intake --> Worker
  Intake --> PDFJS
  Main --> Results
  Worker --> Results
  PDFJS --> OCR
  OCR --> Results
  UI -. "settings only" .-> Settings
  Health
```

A typical operation follows these steps:

1. The visitor picks or drops a file. [`FileUploader`](src/components/pdf/file-uploader.tsx) checks type, emptiness, duplicate selection, and the per-file size limit. PDFs are parsed during validation to catch unreadable and password-protected inputs where appropriate. The default limit is **100 MiB per file**; a large-selection warning uses the device's reported memory when available.
2. The workspace displays the file and tool options. PDF.js supplies page rendering, thumbnails, and selectable text. Blob URLs used for previews are tracked and revoked when files are removed or the workspace is cleaned up.
3. The operation runs locally. Some tools call a library directly from the client workspace; others use [`usePdfWorkerProcessor`](src/hooks/use-pdf-worker-processor.ts) and the typed [PDF worker protocol](src/lib/workers/pdf-worker-types.ts). Input `ArrayBuffer` objects are transferred to [`pdf.worker.ts`](src/workers/pdf.worker.ts), which reports progress, completion, cancellation, or a bounded error.
4. The result is held in browser memory. A download button creates a `Blob` and temporary object URL; the browser writes the downloaded file to the location chosen by the visitor. The application does not save the generated document on its server.
5. Workspaces revoke URLs and release worker references on removal, reset, unmount, and page exit where their lifecycle permits. Browser and OS memory reclamation is not instantaneous or guaranteed to erase bytes immediately.

The PDF worker handles merge, split, organize, images-to-PDF, common edits, password operations, flattening, sanitization, and recipes. It reports whether worker canvases are supported; redaction recipes use the same local pipeline in the tab when they are unavailable. Compression, crop, repair, privacy review, OCR-assisted work, and several conversions have their own client-side orchestration. PDF.js and optional Tesseract also create their own workers. There is no single server-side processing queue.

### Repository map

| Path                                           | Responsibility                                                                                                       |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [`src/app`](src/app)                           | App Router pages, route metadata, sitemap, robots, and `/health`.                                                    |
| [`src/config`](src/config)                     | Tool registry, SEO copy, per-tool privacy descriptions, site URL, security headers, and industry/comparison content. |
| [`src/components/tools`](src/components/tools) | Tool workspaces, options, review queues, status, and result UI.                                                      |
| [`src/components/pdf`](src/components/pdf)     | File selection, validation display, PDF viewer, and page thumbnails.                                                 |
| [`src/hooks`](src/hooks)                       | Worker orchestration for ordinary and batch recipe jobs.                                                             |
| [`src/lib/files`](src/lib/files)               | File validation, safe output names, Blob URL ownership, and browser downloads.                                       |
| [`src/lib/pdf`](src/lib/pdf)                   | PDF parsing, rendering support, editing, redaction, compression, privacy audit, and output checks.                   |
| [`src/lib/recipes`](src/lib/recipes)           | Recipe step definitions, execution, opt-in settings, JSON import/export, integrity trail, and ZIP assembly.          |
| [`src/lib/convert`](src/lib/convert)           | Local PDF, Office Open XML, HTML, Markdown, and CSV conversion.                                                      |
| [`src/lib/scan`](src/lib/scan)                 | Camera/image flattening, perspective correction, English OCR, and searchable PDFs.                                   |
| [`src/lib/privacy`](src/lib/privacy)           | Persistence policy, workspace URL handling, and temporary cleanup.                                                   |
| [`src/workers`](src/workers)                   | Module worker entry point for supported PDF jobs.                                                                    |
| [`public`](public)                             | PWA service worker, manifest, icons, and copied OCR assets.                                                          |
| [`tests`](tests)                               | Unit, browser end-to-end, and synthetic fixture tests.                                                               |
| [`deploy`](deploy)                             | nginx configuration and certificate instructions for self-hosting.                                                   |

The tool list and categories come from [`src/config/tools.ts`](src/config/tools.ts); [`ToolWorkspace`](src/components/tools/tool-workspace.tsx) selects the corresponding UI. The registry is a directory and routing definition, while worker operations are separately defined in `pdf-worker-types.ts`.

### Workspace navigation

The workspace places a searchable tool rail on the left, document previews and results in the centre, tool options on the right, and local-processing/browser-connection status below. On wide screens, drag the separators to resize the panels, or focus a separator and use **Left/Right arrows** and **Home/End**. Panels stack on smaller screens. Switching tools resets the current tool; download results before switching.

The header's **Find a tool** button opens a registry-backed command palette on every page using the site header. **Ctrl+K** or **⌘K** opens it, arrow keys select a match, **Enter** opens the tool in `/workspace#slug`, and **Escape** closes it and restores focus. Search accepts tool names, categories and descriptions.

## Implemented workflows

### Organize and edit

- **Merge, split, organize, rotate, crop:** combine files, export selected pages or ZIPs, reorder/remove/rotate pages, or crop by page boxes or page pictures. A page-box crop can leave content outside the visible box in the PDF; page-picture crop reconstructs the selected area.
- **Watermark, page numbers, headers and footers:** add text to a new PDF using the options in each workspace.
- **Compare PDF:** review two rendered pages side by side with optional synchronized scrolling, zoom and shared page navigation, then compare whitespace-normalized selectable text. Pages are paired by page number; inserted or reordered pages are not automatically aligned. The results identify text changes and added/removed pages, with a coarse before/after text view for large changes. Textless pages are marked **Text not checked**. No OCR runs, and equal text does not establish equal images, annotations, forms, hidden content or visual appearance. Limits are 200 pages and 50 MB per PDF.
- **Annotate and Sign PDF:** place text, highlights, PNG/JPEG images, and drawn, typed or uploaded visual signatures, edit or remove individual overlays, undo changes, then preview and download the exported PDF. Text overlays use Helvetica with Latin-character support; upload an image for other scripts. Existing document text and content remain: overlays are **not redaction**. Visual signatures do not use certificates or establish identity, and editing may invalidate an existing digital signature. The tool supports up to 300 pages and 200 overlays.
- **Repair:** rebuild pages that the parser can read or recover renderable pages as pictures. Repair cannot recover every damaged PDF.
- **Compress:** a lossless rewrite retains selectable text when possible; picture mode renders each page into a JPEG-backed PDF and loses selectable text, links, forms, attachments, and signatures. An optional **target size in MB** (0.01–2048) checks the actual output against the requested maximum. Picture mode tries progressively lower JPEG quality and resolution down to a defined floor. It may report **Target not reached** and still offer the smallest acceptable result. If a rewrite or picture conversion would be larger, the original is kept. Picture pages are added to the output one at a time; there is no fixed 80-page cap, although browser memory still limits large jobs.

### Convert and capture

- **Images to PDF / PDF to images:** local JPG/PNG import or page export with size, fit, format, and resolution controls.
- **PDF to Word, Excel, PowerPoint, HTML:** exports are built from selectable text, detected structure, or rendered page pictures according to each tool's options. Optional English OCR can read pages without selectable text. These are useful reconstructions, not guaranteed desktop-editor fidelity.
- **Word, Excel, PowerPoint, Markdown, CSV to PDF:** Word pages are rendered in the browser; spreadsheet cells use saved values, including cached formula results; PowerPoint imports slide text rather than full design; Markdown and CSV use supported text/table features. Complex fonts, formulas, charts, shapes, and print layouts may not survive.
- **Scan Document:** capture or import images, correct page perspective, and optionally add an English OCR text layer. OCR assets are served from this app's `/ocr` path.

### Privacy and security

- **Privacy Inspector:** inspects supported PDF locations for standard metadata, attachments, JavaScript, form values, hidden text, incremental leftovers, and image EXIF, then can create a sanitized copy.
- **Privacy Risk Scanner:** suggests patterns including Aadhaar, PAN, GSTIN, IFSC, UPI, cards, bank accounts, emails, and phones. Aadhaar candidates use checksum validation. Suggestions require human review; pattern matching and OCR can miss information or produce false positives.
- **Find and Redact PII:** finds selected text patterns or a phrase, optionally scans textless pages with English OCR, and lets the user accept, reject, or draw manual regions. Accepted regions are rasterized into a new PDF. Unaffected pages may be copied as PDF pages.
- **Redact PDF:** lets the user draw regions directly. Rasterization removes the original page objects from affected pages but also removes their searchable text and interactive structure. A black rectangle, crop box, or PDF permission is not treated as redaction.
- **Protect / unlock / flatten:** AES-256 protection for a new PDF, local unlock with a supplied password where the format is supported, and AcroForm flattening. A drawn mark is not a certificate-based digital signature.
- **Document Integrity:** compute SHA-256 or SHA-512, compare two files, or check a supplied hash. A matching hash identifies matching bytes; it does not prove who changed a file or why.
- **GST Invoice:** enter seller, buyer, and line items; calculate CGST/SGST/IGST in the tab and download a PDF.

### Private Recipes and batch mode

[`Private Recipes`](src/components/tools/recipe-workspace.tsx) chains supported PDF steps such as merge, rotate, watermark, page numbering, metadata removal, PII scan/redaction, form flattening, sanitization, and password protection. The current presets are **Send externally**, **Clean a copy**, **Redact a copy**, and **Number a packet**. Steps and their order are visible before execution. Password protection must be the last step.

- **One output / merge** runs one pipeline on the selected PDFs; multiple inputs must begin with Merge PDFs.
- **Batch / separate outputs** runs the same non-merge recipe on each selected PDF, one worker job at a time. One failure does not discard successful outputs. The UI shows per-file progress and checks, can retry failed or unfinished files, and can download results individually or as a ZIP. The ZIP contains successful PDFs and their available JSON check reports; duplicate output names are disambiguated.
- The batch picker can traverse a folder when the browser exposes `showDirectoryPicker`. Multi-file selection remains available when it does not.
- Recipe settings may be saved **only after opt-in** to `localStorage` under `forge.private-recipes.v1`. Saved settings and exported versioned JSON strip passwords. Files, filenames, output bytes, and passwords are not saved with the settings. JSON recipes can be imported locally after schema and step validation. The app previews an import before it replaces the editor steps; it does not run or save the imported recipe automatically. A password-protection step needs a new password before running.
- A recipe displays SHA-256 hashes before and after processing. Those hashes and filenames are local to the result view and may themselves be sensitive.

### Output check reports

Find and Redact, Privacy Risk Scanner, and Recipes can create a local [output check report](src/lib/pdf/output-check-report.ts). Its versioned JSON records the tool version, timestamp, operations, output SHA-256, page count, and individual **passed**, **failed**, or **not checked** outcomes. It omits source filenames and matched text by default.

The report reopens unencrypted output, checks page count, searches for accepted text values in the output text layer, and examines requested sanitization fields in supported PDF locations. For redaction outputs it also renders every page and uses local English OCR to search the rendered pages for accepted text and OCR suggestions. A render failure, OCR failure, or detected accepted value triggers a review warning. OCR absence does not establish visual coverage: scanned pages without reviewed suggestions and manually selected regions still need human review. Password-protected final outputs cannot be reopened by this check. Failed or required unchecked results show a review warning; the download remains available for inspection. The report records counts and outcomes, not matched values. It is a processing record, **not a compliance certificate or proof that all sensitive information was found**.

## Privacy, security, and offline scope

- Document bytes and derived content are processed in the current tab and its local workers. There is no application upload API or document database. On Vercel, anonymous page-view and web-vital measurements use only sanitized public route categories; there are no custom file-action events or document telemetry. The host can still see ordinary page and asset requests; it should not log filenames, passwords, or document-derived data. A browser extension, operating system, or selected download location is outside the app's trust boundary.
- [`src/proxy.ts`](src/proxy.ts) adds a per-request CSP nonce and security headers. Production CSP restricts scripts and connections to the origin; `style-src` still permits `'unsafe-inline'`. PDF.js workers and English OCR assets are bundled or served from the same origin.
- Application code does not use IndexedDB for document recovery. Tesseract is configured with `cacheMethod: "none"`. Opt-in recipe settings are the one localStorage exception.
- **Privacy and offline checks**, available in the workspace, public tool pages and `/offline`, shows sanitized resource observations from page timing and the active service worker. It retains only categories, source and origin classification in memory, with a bounded recent list. It records no URLs, filenames, query strings, bodies or upload-byte counter. Observations may overlap and omit worker, WebSocket or extension activity; the panel includes an independent DevTools verification guide.
- **Prepare offline** explicitly saves the full workspace asset set from a build-generated [manifest generator](scripts/write-offline-manifest.mjs), including tool chunks, fonts and workers. English OCR engines and language data are optional. SHA-256 and byte-length checks verify each asset before a completed package becomes available; a failed preparation preserves the prior completed package. **Check saved assets** detects missing or corrupted assets and, while connected, an outdated saved version. Preparation can repair the package; **Remove offline assets** deletes the prepared package. The small public shell may remain cached. Browser eviction and storage limits still apply.
- The production [service worker](public/sw.js) accepts only same-origin public shell and app assets without query strings. Non-GET requests, arbitrary paths, PDFs/ZIPs, Blob/data URLs and document-derived data are excluded. OCR assets are stored only in the explicitly prepared package. Use `/workspace#tool-slug` for offline tools; individual public tool routes are not saved as HTML. Files must be selected again after a reload because documents are never recovered from persistent storage.
- Every browser test uses a [network audit fixture](tests/e2e/local-test.ts) that rejects unexpected origins, methods, payloads, paths, query strings and WebSockets, including worker requests exposed by the browser context. [Offline workflow tests](tests/e2e/offline-workflows.spec.ts) prepare app assets through an isolated local proxy, close its existing sockets and block all further forwarding, enable browser-context offline mode, reload the workspace and select fresh documents. They cover inspection, sanitization, native and scanned PII review, local OCR, redaction, rendered output checks and reports, plus batch failure/retry, conversion and compression. Separate checks cover cache corruption, version drift, failed preparation, repair and removal. These are declared test boundaries; browser extensions and browser-specific observation gaps remain outside the proof offered by an in-page panel.

See [privacy audit](docs/privacy-audit.md) for the threat model and current controls. Avoid adding document uploads, third-party processing, or additional client telemetry without revisiting this architecture and its tests.

## Technology stack

Versions below reflect [`package.json`](package.json); the lockfile fixes the installed versions.

| Area                   | Technology                                                                                             | Use                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Runtime and UI         | Node.js 24 for development/build; Next.js 16.4 App Router; React 19.2; strict TypeScript               | Routing, server-rendered page shell and SEO, interactive client workspaces.   |
| Styling and components | Tailwind CSS 4, Radix UI, class-variance-authority, clsx, tailwind-merge, Lucide React                 | Responsive UI, accessible primitives, variants, icons.                        |
| Fonts                  | Locally bundled `@fontsource/*` families                                                               | Website and document conversion typography without runtime font CDN requests. |
| PDF reading            | `pdfjs-dist` 6.3                                                                                       | Parse/render pages, preview, text extraction, and page images.                |
| PDF writing/security   | `pdf-lib` 1.17 and `pdf-lib-encrypt` 1.0                                                               | Page edits, assembly, metadata/forms, AES-256 password operations.            |
| OCR and image capture  | Tesseract.js 6, local English trained data, Canvas APIs, `html-to-image`                               | English OCR, raster processing, document capture, and page rendering.         |
| Document packages      | JSZip 3.10, `docx-preview` 0.4                                                                         | ZIP outputs, Office Open XML reading/writing, Word layout preview.            |
| Browser APIs           | File/Blob/Object URL, Web Workers, Web Crypto, Canvas, service worker, optional File System Access API | Local intake, processing, hashing, output, PWA shell, folder selection.       |
| Verification           | Vitest 5, Testing Library, jsdom, Playwright, ESLint 9, Prettier 3 with Tailwind plugin                | Unit/component tests, browser tests, lint, and formatting.                    |
| Hosting                | Next.js standalone Docker image, nginx 1.27, or Vercel                                                 | Serve pages and static assets; no server-side document processing.            |

## Routes

| Path                                    | Purpose                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| `/`                                     | Homepage and workflow entry points.                                                   |
| `/tools`                                | Searchable, categorized directory.                                                    |
| `/tools/[slug]`                         | Tool workspace with tool-specific SEO copy, FAQ, and privacy details.                 |
| `/workspace#slug`                       | Noindex workspace; the tool slug is in the URL fragment rather than the request path. |
| `/compare/[product]`, `/for/[audience]` | Comparison and industry pages.                                                        |
| `/privacy`, `/about`, `/offline`        | Policy, product details, and offline fallback.                                        |
| `/health`                               | Noindex liveness response for deployments.                                            |
| `/tools/merge-pdf/states`               | Noindex UI state reference.                                                           |
| `/sitemap.xml`, `/robots.txt`           | Public route discovery rules.                                                         |

Indexed tool paths can appear in ordinary host access logs. The fragment after `#` in `/workspace#slug` is not part of the HTTP request.

## Development and verification

```bash
npm run dev             # Next.js development server using webpack
npm run typecheck       # TypeScript, no emit
npm run lint            # ESLint
npm run format:check    # Prettier, including Tailwind class order
npm run test:unit       # Vitest
npm run build           # Optimized production build
npx playwright install chromium firefox webkit
npm run test:e2e        # Playwright against the built app
npm run test:dev        # Development hydration, chunk caching, and PWA-to-dev recovery
npm run benchmark       # Synthetic processing measurements in all three browsers
npm run audit           # Production dependency audit, high severity+
npm run release:check   # Release and deployment checks
```

Build before running E2E when `.next` may be stale. [`playwright.config.ts`](playwright.config.ts) starts the production server at `127.0.0.1:3100` and runs Chromium, Firefox, and WebKit projects. [GitHub Actions](.github/workflows/ci.yml) runs quality and browser jobs on pushes to `main` and pull requests, using Node.js 24. The quality job checks audit, release rules, formatting, lint, types, unit tests, and build; the browser job builds and runs Playwright.

Next.js manages its own chunk cache headers: development scripts must revalidate instead of being immutable, while hashed production chunks can be immutable. A development-only deployment ID gives scripts fresh URLs so browsers bypass previously cached unversioned bundles. Development unregisters PDFForge's service worker and removes only its public app caches on that origin. `test:dev` checks versioned scripts, real reloads with browser caching enabled, and recovery when a production PWA origin is reused for development.

## Deployment

### Docker and nginx

The multi-stage [Dockerfile](Dockerfile) builds a Next.js standalone app, copies local OCR assets, and runs as a non-root user. [Docker Compose](docker-compose.yml) starts two app instances behind nginx; the default HTTP port on the host is **8080**.

```bash
docker compose up -d --build
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080). The [production overlay](docker-compose.prod.yml) adds TLS listeners on 443 and 8443 and expects certificate files in `deploy/certs`; configure real certificates before public use. See [release instructions](docs/release.md).

### Vercel

Import this repository with its root as the project directory. [`next.config.ts`](next.config.ts) enables standalone output outside Vercel and omits it on Vercel. Set `NEXT_PUBLIC_SITE_URL` to the public origin for canonical URLs; Vercel URL variables are a fallback.

### Browser and installable app access

Serve the site over HTTPS so people can open it on iPhone, Android, Mac, Linux, and Windows. The [offline page](src/app/offline/page.tsx) explains how to add PDFForge to an iPhone or Android home screen, install it from Chrome or Edge on desktop, or use Safari's Add to Dock on Mac. Installation is optional; the same tools work in a supported browser. Firefox desktop users can use the browser site.

The manifest, icons, service worker, and local processing remain on the same origin. The installed app does not sync selected files with another browser or device. Folder selection appears only when the browser supports it; selecting multiple files is the fallback. Large PDFs and OCR can reach mobile memory limits earlier than on desktop.

Desktop Chromium, Firefox, and WebKit run in the main browser suite. Run `npm run test:mobile` for Android Chrome and iPhone Safari emulation. Before public release, complete the real-device checks in [staging acceptance](docs/acceptance.md).

## Limits and maintenance notes

File preflight, per-tab processing concurrency, cancellation, memory/canvas budgets and repeatable browser measurements are documented in [processing performance](docs/processing-performance.md).

- The default picker limit is **100 MiB per file**. Page count, canvas size, ZIP assembly, and browser memory can impose additional practical limits. An 81-page picture-compression case is tested, but there is no universal unlimited-pages guarantee.
- Target-size compression is best effort. Lossless mode never silently rasterizes; picture mode changes document fidelity. Review the actual byte count and downloaded pages before sharing.
- OCR is English only in the current bundled configuration. A passed text-layer check cannot establish that all image text was detected or visually removed.
- Recipe import accepts the current `forge.private-recipe.v1` schema, with a 256 KiB file limit and at most 100 steps. Folder picking is conditional on browser capability.
- [`docs/architecture.md`](docs/architecture.md) records the original Phase 0 proposal and contains historical assumptions. Use this README and the current source for implemented behavior; [`docs/acceptance.md`](docs/acceptance.md), [`docs/privacy-audit.md`](docs/privacy-audit.md), and [`docs/release.md`](docs/release.md) provide focused test and deployment context.
