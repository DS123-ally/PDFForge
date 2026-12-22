# PDFForge privacy and security audit

Updated: 30 October 2026

This document records the privacy and security review against the Phase 0 threat model. Claims below match the current codebase.

## 1. Document bytes never leave the browser

- Tools read `File` / `ArrayBuffer` objects in the tab and transfer buffers into a same-origin module worker.
- There is no upload API, authentication, or document database. The Vercel-hosted build uses Vercel's same-origin Web Analytics and Speed Insights for anonymous page views and web vitals only; no file-action events are emitted.
- Every local browser test imports `tests/e2e/local-test.ts`. Its browser-context audit rejects non-GET/HEAD requests, request payloads, other origins, unlisted asset paths, unexpected query parameters and WebSockets. Local tests do not enable Vercel monitoring routes. `tests/unit/safe-metrics-url.test.ts` checks that metric URLs are limited to public route categories and exclude queries and hashes. The live Vercel metric payloads still require deployment verification.
- `tests/e2e/offline-workflows.spec.ts` prepares only public assets through an isolated local proxy, seals that proxy against all subsequent forwarding, enables browser-context offline mode and then reloads the workspace before selecting fresh synthetic documents. It exercises inspection, sanitization, native/scanned PII review, OCR, redaction, output checks/reports, batch failure/retry, conversion and compression. The proxy closes existing sockets and rejects every new request, including service-worker fetches that browser offline emulation may miss; cached app assets remain available locally.

Residual risk: a malicious browser extension, corporate TLS interceptor, or the user’s own download folder can still observe files the user opens or saves. That is outside the application trust boundary.

## 2. Network requests

Allowed in production:

- Same-origin navigations and static assets (`/_next/static`, icons, manifest, service worker).
- On Vercel, same-origin analytics and speed scripts and measurement requests. The app limits page URLs to public route categories before these measurements are sent.
- No third-party scripts, fonts, or CDNs on the document-processing path.
- The Privacy and offline checks panel categorizes page resource timing entries and sanitized service-worker observations in a bounded in-memory list. It never retains raw URLs, filenames, query strings, bodies or a claimed upload-byte total. The panel is diagnostic: timing coverage is incomplete and overlapping, and does not inspect WebSockets, extensions or all worker activity. The DevTools guide explains an independent offline check. Browser-context tests supply the external network boundary.

Blocked by Content-Security-Policy `default-src 'self'` plus explicit `connect-src 'self'` (development also allows `ws:` / `wss:` for HMR).

## 3. Security headers

Every route receives:

- Content-Security-Policy (no third-party script/connect; `worker-src 'self' blob:` for PDF.js and the PDF worker)
- Referrer-Policy: `no-referrer`
- X-Content-Type-Options: `nosniff`
- X-Frame-Options: `DENY`
- Permissions-Policy allowing camera on this origin only for Scan Document; microphone, geolocation, payment, USB, and topics remain disabled
- Cross-Origin-Resource-Policy: `same-origin`

`unsafe-eval` is development-only. Production script-src uses a per-request nonce and `'strict-dynamic'` instead of `'unsafe-inline'`. `upgrade-insecure-requests` is omitted so local HTTP and Safari/WebKit Playwright keep loading scripts; production HTTPS should set HSTS at the host.

## 4. Third-party packages

Production runtime dependencies and reasons:

| Package                                       | Reason                                                   |
| --------------------------------------------- | -------------------------------------------------------- |
| `next`, `react`, `react-dom`                  | Application framework                                    |
| `pdfjs-dist`                                  | Local rendering, text extraction, raster export          |
| `pdf-lib`, `pdf-lib-encrypt`                  | Local PDF mutation, AES-256 protect/unlock               |
| `jszip`                                       | Local ZIP downloads                                      |
| `lucide-react`                                | Icons                                                    |
| `clsx`, `tailwind-merge`                      | Class composition                                        |
| `tesseract.js`                                | Optional on-device OCR (lazy-loaded; models from `/ocr`) |
| `@vercel/analytics`, `@vercel/speed-insights` | Anonymous page-view and web-vital measurement on Vercel  |

No ads, auth, ORM, or error-monitoring packages are present. CI runs `npm audit --audit-level=high` on every pull request.

## 5. Logging and error handling

- Error UI does not print `error.message` (which could include filenames).
- Worker errors use coded messages, not raw library dumps.
- Passwords exist only in the current operation; password tools terminate the worker after the job.

## 6. IndexedDB, cache, and service worker

- IndexedDB is not opened by application code. Scan Document OCR uses `cacheMethod: "none"` so Tesseract does not store traineddata in IndexedDB.
- Object URLs are tracked and revoked on file removal, unmount, page hide (except back-forward cache), and before unload.
- Service worker cache `pdfforge-shell-v7` stores selected public shell pages and eligible static assets. Requests with query strings, non-GET methods, arbitrary paths, external origins, blob/data URLs and PDF/ZIP content are excluded. Workspace fragments select a tool locally. The service worker retrieves the saved public shell by pathname.
- Explicit offline preparation uses a `forge.offline.v1` build manifest containing app assets and six allowlisted files for each optional engine, English OCR and Office layout. Each saved asset is checked against its byte length and SHA-256. Prepared caches use `pdfforge-offline-v1-*`. The setup marker records the manifest, preparation time and selected engines. A completed package stays available until its replacement passes verification.
- Readiness checks inspect the actual saved entries, optionally rehash them, and check the current manifest version when connected. Missing/corrupt assets cannot produce a ready result. Users can repair or remove the prepared package. Browser storage eviction remains possible after any successful check. Offline HTML is restricted to public shell paths; all tools run through `/workspace#slug`.
- `localStorage` is unused for documents. PDF Workflows may store opt-in step settings in `forge.private-recipes.v1` with passwords and PDF bytes stripped.
- Find a tool stores up to three registry tool titles in `forge.recent-tools.v1`, newest first.
- Explicitly pinning a favorite stores only public registry tool titles in `forge.favorite-tools.v1`. Unpinning the last tool removes the key. Documents, filenames and editing history are never included.

## 7. Threat-model follow-up

| Threat                                  | Status                                                                                                         |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Accidental document upload or telemetry | Mitigated: no upload API, CSP, local e2e network assertions, allowlisted metric URLs and no file-action events |
| Filename/text/password leakage          | Mitigated: no content logging; sanitized download names                                                        |
| XSS reading in-memory files             | Mitigated: React escaping, CSP, JSON-LD serialized with escaped `<`                                            |
| Stale object URLs                       | Mitigated: registry plus pagehide cleanup                                                                      |
| Service worker caching private data     | Mitigated: allowlist and sensitive-type deny                                                                   |
| Supply-chain compromise                 | Mitigated: lockfile, audit job, no extra runtime CDNs                                                          |
| Host access logs                        | Partial: public `/tools/[slug]` pages are indexed; `/workspace#slug` is a noindex alternative                  |
| Browser extensions                      | Mitigated: nonce CSP plus warning for extension-scheme resources                                               |

## 8. Residual risk

- `style-src` still allows `'unsafe-inline'` for Tailwind and React `style` attributes. Script hydration uses a nonce, not `'unsafe-inline'`.
- Indexed public tool pages (`/tools/merge-pdf`) appear in host access logs by design so search engines can crawl unique content. Use `/workspace#merge-pdf` when the tool name should stay in the hash.
- Chrome/Firefox isolated-world content scripts can run without injecting `chrome-extension:` URLs. The on-page warning covers extension-scheme nodes; a clean profile is still the strongest control.
- WebKit Playwright cannot reliably emulate offline service-worker reloads on Windows; Chromium and Firefox cover that path.
