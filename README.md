<img src="public/icons/icon-192.png" alt="PDFForge logo" width="80" height="80" />

# PDFForge

**Merge, split, and work with PDFs right in your browser.**

PDFForge keeps standard document processing on your device. Choose a tool, add your files, and download the result when it is ready. No account or document upload is required. Optional Chat with PDF sends selected text excerpts to the AI provider you choose.

[Try PDFForge](https://pdfforge.cv/) · [Open workspace](https://pdfforge.cv/workspace) · [Browse tools](https://pdfforge.cv/tools) · [Report an issue](https://github.com/DS123-ally/PDFForge/issues) · [Releases](https://github.com/DS123-ally/PDFForge/releases)

The [Aadhaar and PAN masking page](https://pdfforge.cv/tools/mask-aadhaar-pan-pdf) opens the local redaction workspace; use Custom phrase for exact PAN values and review all matches. The [masking guide](https://pdfforge.cv/guides/how-to-mask-aadhaar-pan-in-pdf) explains the steps.

The catalog includes **10 main tools** for everyday PDF work and **33 advanced tools** for tasks such as Office conversion, OCR, forms, and redaction. Each public tool page includes instructions and answers to common questions.

https://github.com/user-attachments/assets/bc160775-1f25-4e5b-ac18-3d3b288eb953

## Contents

- [Use PDFForge](#use-pdfforge)
- [Tool catalog](#tool-catalog)
- [PDF Workflows and batch processing](#pdf-workflows-and-batch-processing)
- [Offline use and installation](#offline-use-and-installation)
- [Privacy and monitoring](#privacy-and-monitoring)
- [Capabilities and limits](#capabilities-and-limits)
- [Run locally](#run-locally)
- [Development and verification](#development-and-verification)
- [Deployment](#deployment)
- [How it works](#how-it-works)
- [Project structure and documentation](#project-structure-and-documentation)
- [Contributing and feedback](#contributing-and-feedback)
- [License](#license)

## Use PDFForge

1. Open the [workspace](https://pdfforge.cv/workspace) and choose a tool.
2. Select or drop your files, then review the available options.
3. Run the tool and inspect the preview or output checks.
4. Download the result to your device before switching tools or closing the tab.

The workspace includes a searchable tool list, a document and results area, tool options, and processing status. Panels stack on smaller screens. On wide screens, resize the panels by dragging a separator or using **Left/Right arrows** and **Home/End** while it is focused.

Use **Find a tool**, **Ctrl+K**, or **⌘K** to search by name, category, or description. Use arrow keys to select a result, **Enter** to open it, and **Escape** to close the search.

Search also understands tasks such as **join PDFs**, **reduce size**, **JPG to PDF**, and **sign PDF** across the directory, workspace, sidebar, and tool picker. The workspace offers four quick task shortcuts. Filtered lists show a result count and a **Clear filters** action. Search text stays in memory and is never saved or added to the URL.

Selected documents are temporary. Reloading the page or switching tools does not restore your files or unfinished work.

Pin tools in the directory or workspace to keep a **Favorite tools** list on this device. Only public tool names are saved; unpinning removes them. Favorites remain available after a reload and are shared between tabs on the same origin.

After compression, compare original and output previews with synchronized page and zoom controls, file sizes, and the percentage saved. Organize PDF and Annotate PDF support session-only **Undo** and **Redo**. Making a new edit clears redo history; changing or clearing the document clears both histories.

## Tool catalog

### Main tools

These 10 tools appear first on the homepage, in the directory, workspace, and tool search.

| Tool                                                                   | What it does                                                                |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| [Merge PDF](https://pdfforge.cv/tools/merge-pdf)                       | Combine multiple PDFs in the order you choose.                              |
| [Split PDF](https://pdfforge.cv/tools/split-pdf)                       | Extract individual pages or page ranges into separate files.                |
| [Organize PDF](https://pdfforge.cv/tools/organize-pdf)                 | Reorder, rotate, and review likely blank pages before removing them.        |
| [Compress PDF](https://pdfforge.cv/tools/compress-pdf)                 | Rewrite a PDF or reduce page images, with an optional target size.          |
| [Images to PDF](https://pdfforge.cv/tools/images-to-pdf)               | Arrange JPG/PNG images and choose page size, orientation, margins, and fit. |
| [PDF to Images](https://pdfforge.cv/tools/pdf-to-images)               | Export selected pages as JPG or PNG at a chosen resolution.                 |
| [Add Watermark](https://pdfforge.cv/tools/add-watermark)               | Add a text watermark with position, opacity, and rotation controls.         |
| [Add Page Numbers](https://pdfforge.cv/tools/add-page-numbers)         | Number pages or apply continuous Bates labels across an ordered PDF batch.  |
| [Remove Metadata](https://pdfforge.cv/tools/remove-metadata)           | Clear supported document properties; visible page content is not removed.   |
| [Password Protect PDF](https://pdfforge.cv/tools/password-protect-pdf) | Create an AES-256 password-protected copy locally.                          |

### Advanced tools

Compare PDF uses selectable text to line up pages after insertions and deletions. Scans and repeated pages may need visual review.

| Category     | Tools                                                                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Organize — 7 | ID Card Sheet; Document Packet Builder; Print Readiness Check; PDF Accessibility Checker; Bookmark Editor; Repair PDF; PDF Workflows                |
| Edit — 6     | Fill PDF Forms; Compare PDF; Annotate and Sign PDF; Rotate PDF; Crop PDF; Add Headers and Footers                                                   |
| Convert — 10 | Scan Document; PDF to Word; PDF to Excel; PDF to PowerPoint; PDF to HTML; Word to PDF; Excel to PDF; PowerPoint to PDF; Markdown to PDF; CSV to PDF |
| Privacy — 4  | Privacy Risk Scanner; Privacy Inspector; View Metadata; Extract Text                                                                                |
| Security — 5 | Unlock PDF; Find and Redact PII; Redact PDF; Flatten PDF; Document Integrity                                                                        |
| Business — 1 | GST Invoice                                                                                                                                         |

The [tool registry](src/config/tools.ts) defines names, categories, routes, and collections. Fill PDF Forms also accepts a UTF-8 CSV for AcroForm templates: use exact field names as headers to build a ZIP with one editable copy per data row (up to 100 rows, 1 MB CSV). Blank cells keep template values; choice fields accept one selection per cell.

## PDF Workflows and batch processing

[PDF Workflows](https://pdfforge.cv/tools/private-recipes) runs several PDF operations in sequence. The interface guides you through three stages:

1. **Add your PDFs:** choose one combined output or separate outputs for each file.
2. **Build your workflow:** select a preset or add, reorder, and remove steps in the main editing area.
3. **Run and download:** review the settings, run the workflow, and download the result.

Presets include **Send externally**, **Clean a copy**, **Redact a copy**, and **Number a packet**. Supported steps include merge, rotate, watermark, page numbers, headers/footers, metadata removal, PII scan/redaction, form flattening, privacy sanitization, and password protection. Password protection must be the last step.

| Mode                         | Behavior                                                                                                                                                                                      |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **One output / merge**       | Produces one PDF. A workflow with multiple source PDFs must begin with Merge PDFs.                                                                                                            |
| **Batch / separate outputs** | Runs the same non-merge workflow on each PDF, one worker job at a time. Failed files do not discard successful results. Retry unfinished files and download outputs individually or in a ZIP. |

Batch ZIPs include successful PDFs and available JSON check reports, with duplicate output names disambiguated. Batch Workflows, Merge PDF, Document Packet Builder, and batch page numbering can select a folder using the directory picker or a browser directory input. PDFs from subfolders are ordered by relative path for review. You can also choose files individually.

### Save or import a workflow

Expand **Save or import a workflow** to access the optional settings controls.

- Saving on this device requires opt-in. Only workflow settings are stored under `forge.private-recipes.v1` in localStorage.
- PDFs, filenames, output bytes, and passwords are excluded from saved settings and exported recipe JSON.
- JSON imports are validated and previewed before you apply them. Importing does not automatically run or save a workflow.
- Password-protection steps require a password to be entered again after loading or importing.
- Imports use the `forge.private-recipe.v1` schema, with a maximum size of 256 KiB and at most 100 steps.

### Output checks

Some privacy and workflow tools generate local check reports containing operations, an output hash, page counts, and **passed**, **failed**, or **not checked** results. Source filenames and matched text are omitted by default.

Checks can reopen unencrypted output, inspect supported metadata locations, render pages, and use local English OCR to look for accepted redaction values. Encrypted final output cannot be reopened by these checks. A failed or required unchecked result displays a review warning, while keeping the download available for inspection.

These reports are processing records, not compliance certificates or proof that every sensitive item was found. Manually selected redactions and pages without reviewed OCR suggestions still need visual review. Workflow integrity hashes are local to the result view and may themselves be sensitive.

## Offline use and installation

PDFForge works in a supported desktop or mobile browser. Installation is optional and depends on the browser and operating system. The [offline and installation page](https://pdfforge.cv/offline) explains the available browser installation options.

**Offline use requires preparation while connected:**

1. Open **Privacy and offline checks** on the offline page.
2. Choose **Prepare offline** to save the workspace application assets.
3. Select English OCR or Office layout if you need those engines while disconnected. Office layout adds about 80 MB.
4. Run **Check saved assets** before disconnecting.
5. Reopen `/workspace` or a workspace link such as `/workspace#merge-pdf`, then select your documents again.

Preparation saves app code, fonts, workers, and the optional engines you select. It verifies asset sizes and SHA-256 hashes against the build manifest. A failed preparation preserves the previous completed package. **Check saved assets** detects missing or corrupted assets and, while online, a changed app version. **Remove offline assets** removes the prepared package.

Documents and generated files are never included in the offline package. Individual `/tools/[slug]` pages are not saved as offline HTML; use the workspace. Browser storage can be cleared or evicted, so installation alone does not guarantee offline availability.

Camera access and installable-app features require HTTPS or a supported localhost context. Large files and OCR can reach phone memory limits earlier than on desktop.

## Privacy and monitoring

PDFForge separates document processing from ordinary website hosting and usage measurements.

| Data                                                                | Handling                                                                                                                                                                                     |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Documents, images, extracted text, previews, OCR results, passwords | Processed in the current browser tab and local workers. No application upload API or server-side document store.                                                                             |
| Generated PDFs, images, and ZIPs                                    | Created locally and saved through the browser's download mechanism.                                                                                                                          |
| Document recovery                                                   | No document persistence in localStorage, sessionStorage, IndexedDB, or the service-worker cache.                                                                                             |
| Saved workflows                                                     | Opt-in settings only, excluding files, filenames, output bytes, and passwords.                                                                                                               |
| Chat with PDF                                                       | Selected text excerpts, source filenames and page numbers, questions, recent chat turns, and your API key pass through PDFForge to your selected AI provider. Original PDF bytes stay local. |
| Saved AI connection                                                 | Opt-in provider, model, custom endpoint when applicable, and API key stored unencrypted in browser localStorage.                                                                             |
| Offline package                                                     | Public application assets and explicitly selected English OCR or Office layout assets.                                                                                                       |
| Vercel measurements                                                 | Aggregate page views and browser performance measurements using sanitized public route categories. No custom file-action events or document data.                                            |
| Hosting requests                                                    | The host receives normal page and asset requests. Public tool paths can appear in hosting logs.                                                                                              |

### Optional AI chat

[Chat with PDF](https://pdfforge.cv/ai-tools/chat-with-pdf) supports Google Gemini, OpenAI, Anthropic, and custom OpenAI-compatible chat-completions endpoints at public HTTPS addresses. Users supply their own API key and model ID; model access, usage charges, and limits depend on their provider account. A custom endpoint must implement the supported chat-completions protocol and be trusted with the text and key sent to it.

PDF text is extracted in the browser. Each question sends selected excerpts, source filenames and page numbers, the question, recent chat turns, and the key through a text-only server relay. PDFForge application code does not store or log these requests or answers. The selected provider's terms and privacy policy apply. AI answers may be incomplete or incorrect; use the page citations to check the source. Chat needs a network connection and is separate from the local PDF tools.

Connection settings and keys stay in the current tab unless the user chooses **Remember connection on this device**. That opt-in saves the connection unencrypted in localStorage until removed or browser data is cleared; avoid it on shared devices. PDF documents and chat messages are not saved with the connection.

### Usage and performance measurements

On Vercel, the app includes **Web Analytics** and **Speed Insights**. The [measurement filters](src/lib/monitoring/safe-metrics-url.ts) remove URL queries and fragments, replace tool/audience paths with public route categories, and reject unknown paths and custom analytics events. The application does not include session replay or send filenames, document contents, passwords, file counts, or generated outputs as analytics events.

Web performance measurements describe page loading and responsiveness; they do not measure each PDF processing job. Use the synthetic benchmark suite when investigating document-processing performance. Hosting request volume, response times, and errors can be monitored separately through Vercel Observability.

### Local data and security boundaries

The app releases object URLs and worker references when files are removed, tools reset, or workspaces close. Browser and operating-system memory reclamation is not immediate secure erasure. Downloads remain wherever the user saves them; browser extensions, the OS, and that storage location are outside the application's control.

A per-request CSP nonce and security headers restrict resources and connections. Fonts, PDF.js workers, and OCR assets are served from the same origin. Production styles still allow inline styles. Tesseract uses `cacheMethod: "none"`.

The **Privacy and offline checks** panel shows bounded, sanitized resource observations in memory. It does not record full URLs, request bodies, or filenames, and it is not proof of complete network coverage. An independent DevTools verification guide is included.

The fragment in `/workspace#merge-pdf` is not sent in the HTTP request; public paths such as `/tools/merge-pdf` are visible to the host. See the [privacy policy](https://pdfforge.cv/privacy) and [privacy audit](docs/privacy-audit.md) for more detail.

## Capabilities and limits

| Area                         | What to expect                                                                                                                                                                                                                                                                                             |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| File size and performance    | The default picker limit is **100 MiB per file**, with tool-specific limits where applicable. Page count, canvas dimensions, ZIP assembly, and device memory impose additional limits. There is no universal unlimited-file or user-capacity guarantee.                                                    |
| Compression                  | Lossless mode keeps selectable text where possible. Picture mode rasterizes pages and can remove text selection, links, forms, attachments, and signatures. Target size is best effort; the tool may report **Target not reached**. A larger conversion is not substituted for a smaller original.         |
| Office and text conversion   | Word, Excel and PowerPoint print to PDF with local LibreOffice. Fonts and unsupported Office features can render differently. Excel follows the saved print area. Lightweight mode offers a Word page preview, plain cell tables or slide text. Markdown and CSV support selected text and table features. |
| OCR and scanning             | The bundled OCR language is **English**. Scan Document supports local image capture/import and perspective correction. OCR can miss text or produce incorrect matches.                                                                                                                                     |
| Redaction and privacy review | Pattern detection can produce false positives and miss sensitive information. Accepted redactions rasterize affected pages and lose their original searchable text and interactive structure. Review the downloaded output.                                                                                |
| Cropping                     | A page-box crop can leave hidden content outside the visible box. Picture cropping reconstructs the chosen area. Cropping and ordinary annotation overlays are not redaction.                                                                                                                              |
| PDF comparison               | Aligns pages by text and scan thumbnails. Correct uncertain pairs or mark a page unmatched. Insertions and deletions appear separately. Review scanned wording, visual changes and reordered pages manually. Supports 200 pages and 50 MB per PDF.                                                         |
| Annotations and signatures   | Text, highlights, images, and drawn/typed/uploaded signatures are visual overlays. They are not certificate-based digital signatures and may invalidate existing signatures. Text overlays support Latin characters; use an image for other scripts. Limits: 300 pages and 200 overlays.                   |
| Passwords and flattening     | Protection creates an AES-256 copy. Unlock requires a supplied password and a supported format. Flattening applies to AcroForm fields.                                                                                                                                                                     |
| Repair and integrity         | Repair recovers only pages that can be parsed or rendered. SHA-256/SHA-512 comparisons identify matching bytes; they do not establish authorship or intent.                                                                                                                                                |

Privacy Inspector examines supported locations for metadata, attachments, JavaScript, form values, hidden text, incremental leftovers, and image EXIF. Privacy Risk Scanner suggests identifier patterns such as Aadhaar, PAN, GSTIN, IFSC, UPI, cards, bank accounts, email addresses, and phone numbers. These findings require human review.

With **Preserve document layout** selected, Word, PowerPoint and Excel show missing font families when you choose a file. Select **Add missing fonts** to open the font picker and supply the original TTF or OTF files, or continue with substitute fonts. The check runs locally before the Office renderer loads. Use the PDF preview to verify individual font weights, characters and pagination.

More detail is available in [processing performance](docs/processing-performance.md) and the individual tool pages.

## Run locally

### Requirements

- **Node.js 24**, matching [`.nvmrc`](.nvmrc). The package declares Node.js `>=22.13.0`.
- npm and the committed `package-lock.json`.
- A current browser with the required File, Worker, Canvas, and Web Crypto APIs.

### Development setup

```bash
git clone https://github.com/DS123-ally/PDFForge.git
cd PDFForge
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Installation copies the OCR files, PDF fonts and versioned Office renderer into `public`. The Office renderer loads when someone starts a layout conversion or explicitly prepares it for offline use.

### Environment configuration

Copy [`.env.example`](.env.example) to `.env` to configure the development URL.

```dotenv
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Canonical URLs, social metadata, the sitemap, and robots.txt use `https://pdfforge.cv` as the public origin.

The `VERCEL` environment controls whether the Vercel measurement components are rendered.

### Production preview

```bash
npm run build
node scripts/start-e2e-server.mjs 3000
```

The local preview helper copies `public` and static assets into the standalone build and starts its server. Use the deployment options below for public hosting.

The build generates `public/offline-assets.json`. Deploy it with its matching application chunks, OCR assets and versioned Office engine. Serve the precompressed `.gz` files as ordinary binary files. The worker decompresses them. Preserve the app’s isolation headers for both pages and workers.

## Development and verification

| Command                 | Purpose                                                                      |
| ----------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`           | Start the Next.js development server using webpack.                          |
| `npm run build`         | Build the production app and generate the offline manifest.                  |
| `npm run lint`          | Run ESLint.                                                                  |
| `npm run typecheck`     | Check TypeScript without emitting files.                                     |
| `npm run format:check`  | Check Prettier formatting and Tailwind class ordering.                       |
| `npm run format`        | Apply repository formatting.                                                 |
| `npm run test:unit`     | Run Vitest unit and component tests.                                         |
| `npm run test:e2e`      | Run the main Chromium, Firefox, and WebKit browser suite.                    |
| `npm run test:mobile`   | Run Android Chrome and iPhone Safari emulation.                              |
| `npm run test:dev`      | Check development hydration, chunk caching, and PWA-to-development recovery. |
| `npm run benchmark`     | Run synthetic processing benchmarks and summarize results.                   |
| `npm run audit`         | Audit production dependencies at high severity and above.                    |
| `npm run release:check` | Validate release packaging and documentation markers.                        |
| `npm run ocr:assets`    | Refresh bundled local OCR assets.                                            |
| `npm run office:assets` | Package the pinned Office renderer for same-origin, on-demand loading.       |
| `npm run icons:pwa`     | Regenerate installable-app icons.                                            |

Install Playwright browsers once, then build before running production browser tests:

```bash
npx playwright install chromium firefox webkit
npm run build
npm run test:e2e
npm run test:mobile
```

The default [Playwright configuration](playwright.config.ts) starts the built app on `127.0.0.1:3100`. Use `PLAYWRIGHT_PORT` or `PLAYWRIGHT_BASE_URL` when configuring another test origin.

[GitHub Actions CI](.github/workflows/ci.yml) runs quality and browser jobs for pushes to `main` and pull requests. Quality includes dependency audit, release checks, formatting, lint, types, unit tests, and a production build. The browser job runs both the main and mobile suites. Check the [current CI results](https://github.com/DS123-ally/PDFForge/actions/workflows/ci.yml) for the revision being released.

Every browser test uses a shared [network audit fixture](tests/e2e/local-test.ts) that checks same-origin resource allowlists, request methods and payloads, unexpected WebSockets, and browser runtime/hydration errors. Offline tests prepare assets, block further network access, reload, and operate on fresh synthetic documents.

Emulation and browser-engine tests do not replace real-device checks for memory, camera access, installation, and downloads. WebKit offline service-worker reload is skipped on Windows; Chromium and Firefox cover that path. Use the [acceptance checklist](docs/acceptance.md) for release sign-off.

Development unregisters this app's service worker and clears its public app caches on that origin to avoid stale production bundles. It also uses versioned development script URLs. See `test:dev` for regression coverage.

## Deployment

### Vercel

1. Import this repository and select the directory containing `package.json` as the project root.
2. Use the Next.js framework preset, Node.js 24, and the `npm run build` build command.
3. Set `NEXT_PUBLIC_SITE_URL` to your public HTTPS origin.
4. Enable Web Analytics and Speed Insights in the project if you want the app's existing usage and performance measurements.
5. Deploy, then check `/health`, the public pages, and a local file-processing/download flow.

[`next.config.ts`](next.config.ts) omits standalone output on Vercel. No document-processing service, upload bucket, or database needs to be provisioned.

### Docker and nginx

The [Dockerfile](Dockerfile) builds a standalone app and runs it as a non-root user. Set `NEXT_PUBLIC_SITE_URL` in the Compose environment or root `.env` **before building**. For local Docker use, set it to `http://localhost:8080`.

```bash
docker compose up -d --build
```

Open [http://localhost:8080](http://localhost:8080).

The default [Compose configuration](docker-compose.yml) runs two app instances behind nginx. For public HTTPS hosting, configure certificates under `deploy/certs` and use the [production overlay](docker-compose.prod.yml):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

The overlay exposes ports 80/443 and 8080/8443. Certificate setup, caching rules, resource limits, and rollback steps are documented in the [release runbook](docs/release.md).

### Operations and scaling

The host serves pages, application assets, and `GET /health`. PDF and OCR work consumes each visitor's device resources, so hosting capacity and local processing performance are separate concerns. Vercel provides hosting traffic routing; the Docker setup uses nginx. Analytics tools do not balance traffic.

Monitor page/asset latency, errors, cache behavior, and hosting resource use. Do not log document bytes, filenames, passwords, or request bodies. Do not infer a guaranteed concurrent-user capacity from local benchmarks.

Serve public deployments over HTTPS, keep `/sw.js` fresh, and deploy the offline manifest with its matching assets. Static HTML export is not supported because the application uses server routes and per-request security nonces.

## How it works

```mermaid
flowchart LR
  Host["Web host: pages and app assets"] --> Browser["Browser workspace"]
  Files["Your local documents"] --> Browser
  Browser --> Processing["Local PDF and OCR processing"]
  Processing --> Results["Preview, checks, and downloads"]
  Browser -. "Optional settings only" .-> Settings["Browser storage"]
```

File intake validates types, empty files, duplicate selections, size limits, and readable PDF inputs where appropriate. PDF.js supplies previews and text extraction. Some operations run directly in the tab; others transfer buffers to the PDF processing worker. PDF.js and optional Tesseract also use local workers. Redaction recipes can fall back to in-tab processing when worker canvases are unavailable.

Results remain in browser memory until downloaded. Temporary Blob URLs are revoked during the relevant cleanup lifecycle. The service worker accepts only allowlisted same-origin public assets and excludes documents, generated PDFs/ZIPs, non-GET requests, and document-derived data.

### Technology

| Area                     | Libraries and APIs                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| Application              | Next.js 16.4 App Router, React 19.2, TypeScript, Node.js 24                               |
| Interface                | Tailwind CSS 4, Radix UI, Lucide React, locally bundled Fontsource fonts                  |
| PDF processing           | PDF.js, pdf-lib, pdf-lib-encrypt                                                          |
| OCR and images           | Tesseract.js 6, local English language data, Canvas, html-to-image                        |
| Document packages        | LibreOffice WebAssembly, JSZip, docx-preview and local Office Open XML conversion         |
| Browser platform         | File/Blob APIs, Web Workers, Web Crypto, service workers, optional File System Access API |
| Verification             | Vitest, Testing Library, Playwright, ESLint, Prettier                                     |
| Hosting and measurements | Vercel or Docker/nginx; Vercel Web Analytics and Speed Insights on Vercel                 |

[`package.json`](package.json) declares the dependencies; [`package-lock.json`](package-lock.json) records the resolved versions.

## Project structure and documentation

| Path                                                                                                                   | Responsibility                                                             |
| ---------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [`src/app`](src/app)                                                                                                   | Pages, metadata, sitemap, robots, and health endpoint.                     |
| [`src/config`](src/config)                                                                                             | Tool catalog, collections, copy, site origin, and security headers.        |
| [`src/components/tools`](src/components/tools)                                                                         | Tool editors, workflows, options, progress, and results.                   |
| [`src/components/pdf`](src/components/pdf)                                                                             | File selection, viewer, and page thumbnails.                               |
| [`src/hooks`](src/hooks)                                                                                               | Single-job and batch processing orchestration.                             |
| [`src/lib/pdf`](src/lib/pdf)                                                                                           | PDF editing, parsing, redaction, inspection, and output checks.            |
| [`src/lib/convert`](src/lib/convert) and [`src/lib/scan`](src/lib/scan)                                                | Document conversion, image capture, perspective correction, and OCR.       |
| [`src/lib/recipes`](src/lib/recipes)                                                                                   | Workflow definitions, execution, import/export, and batch ZIPs.            |
| [`src/lib/files`](src/lib/files), [`src/lib/privacy`](src/lib/privacy), and [`src/lib/monitoring`](src/lib/monitoring) | File validation/downloads, privacy controls, and measurement sanitization. |
| [`src/workers`](src/workers)                                                                                           | PDF processing worker entry point.                                         |
| [`public`](public) and [`scripts`](scripts)                                                                            | Service worker, icons, OCR assets, build helpers, and checks.              |
| [`tests`](tests)                                                                                                       | Synthetic fixtures, unit tests, browser tests, and benchmarks.             |
| [`deploy`](deploy)                                                                                                     | nginx configuration and certificate setup.                                 |

Useful routes include `/`, `/tools`, `/tools/[slug]`, `/workspace#slug`, `/privacy`, `/about`, `/offline`, and `/health`. Comparison and audience pages live under `/compare/[product]` and `/for/[audience]`. The workspace, offline page, health route, and UI state-reference page are marked noindex.

| Guide                                                    | Use it for                                                                        |
| -------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [Release runbook](docs/release.md)                       | Hosting, HTTPS, private monitoring, scaling, and rollback.                        |
| [Acceptance checklist](docs/acceptance.md)               | Browser, real-device, privacy, and release checks.                                |
| [Privacy audit](docs/privacy-audit.md)                   | Threat model, data boundaries, and controls.                                      |
| [Processing performance](docs/processing-performance.md) | File limits, memory budgets, cancellation, and benchmarking.                      |
| [Original architecture plan](docs/architecture.md)       | Historical planning context; some assumptions predate the current implementation. |

## Contributing and feedback

Bug reports, documentation improvements, accessibility fixes, and small focused pull requests are welcome.

1. Open an [issue](https://github.com/DS123-ally/PDFForge/issues) with the tool name, browser/OS, steps to reproduce, expected behavior, and actual behavior.
2. Use a synthetic or fully anonymized sample when a document is needed. Do not attach private documents, passwords, or personal identifiers.
3. For code changes, create a branch, keep the change focused, and run the relevant formatting, lint, type, and test checks.
4. Update documentation when changing tool behavior, supported formats, limits, persistence, or deployment requirements.

Preserve local document processing. Changes that introduce document uploads, external processing, persistent document storage, or additional telemetry need corresponding privacy-design and test updates. Browser failures should be investigated rather than hidden by weakening the shared privacy audit.

Created by [Dinesh Seervi] (https://github.com/DS123-ally).

## License

Licensed under the [Apache License 2.0](LICENSE). Third-party dependencies retain their own licenses. The [Office renderer notice](public/licenses/office/NOTICE.txt) includes the upstream source, local loader changes and license.
