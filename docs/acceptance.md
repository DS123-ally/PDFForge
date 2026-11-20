# Staging acceptance checklist

Run this on a staging origin that uses HTTPS and a production `next start` (or equivalent) build. Mark each item only after a human or automated check.

## Browsers

- Chromium (current Chrome or Edge), desktop and a ~375px phone width
- Firefox, desktop
- WebKit / Safari, desktop (iOS Safari if a device is available)
- Android Chrome and iPhone Safari, real devices for release sign-off

Automated coverage: Playwright projects `chromium`, `firefox`, and `webkit`, plus `android-chrome` (Pixel 7) and `ios-safari` (iPhone 13) emulation in `npm run test:mobile`. Emulation checks layout, installation information, local merge/download, and photo-to-PDF. It does not establish real-device memory, camera, or OS download behavior. WebKit offline service-worker reload is skipped on Windows; Chromium and Firefox cover that path.

## Real-device and platform checks

- Open the HTTPS staging URL in iPhone Safari and Android Chrome, then add PDFForge to the home screen using the browser menu. Confirm the icon, standalone launch, and in-app navigation.
- Open the same URL in current Chrome/Edge/Firefox on Windows, Safari/Chrome/Firefox on macOS, and Chrome/Firefox on Linux. Confirm home, tools, workspace, file picker, and download.
- On each phone, import a PDF from Files or the device picker, run a small merge and a scan from a camera or gallery photo, and open the downloaded PDF in the OS file viewer.
- Prepare offline assets while online; reopen the installed app offline, select a fresh file, run a small supported tool, and confirm that documents are absent from Cache Storage.
- Test a large file on each target phone to establish a realistic device limit. Confirm that cancel and memory warnings remain usable.
- Update the installed app and confirm the reload prompt, saved asset check, and fresh download. Repeat in portrait and landscape without horizontal overflow or controls hidden by the home indicator.

## Smoke

- Home loads, no horizontal overflow at 375px, mobile menu opens from the keyboard
- All tools directory search and category hash filters
- Global Find a tool opens with Ctrl+K / ⌘K; search names/categories/descriptions, select with arrow keys and Enter, close with Escape, retain focus inside the dialog and restore it on close
- Workspace shows the tool rail, preview/results, options and bottom status; wide-screen separators resize by dragging or Left/Right arrows and Home/End, and panels stack without horizontal overflow at 375px
- Switching tools and returning to the workspace hub update the selected tool and reset its document; browser Back/Forward remains usable
- Open a workspace tool and confirm its description leads directly into the tool panels. Check the instructions on its public tool page and open Privacy and offline checks on the offline page.
- Select a folder of PDFs containing nested folders, repeated filenames, and non-PDF files. Check that only PDFs appear, sorted by relative path, and normal file selection still works afterward.
- Fill an AcroForm template from a two-row UTF-8 CSV, reopen both PDFs in the ZIP, and check that blank cells retain the template values. An invalid header or field value must explain the problem without offering a partial ZIP.
- Merge PDF: add two files, merge, download, no document POST
- PDF Workflows: drop two PDFs, merge then page numbers, optional opt-in settings save (no PDF or password in localStorage)
- Split PDF range ZIP and Organize PDF save
- Images to PDF, PDF to Images, PDF to Word/Excel/PowerPoint/HTML
- Print the Word, PowerPoint and Excel samples in `tests/fixtures/office`. Check the Word pages for repeating headers, footers and a picture. Check both slide proportions and the image-only slide. Check the printed spreadsheet for its chart, calculated currency total, formatted date, header and footer. Verify hidden and out-of-area cells stay outside the PDF.
- Scan Document (camera + on-device OCR)
- Rotate PDF, Remove Metadata, View Metadata, Extract Text (OCR empty pages)
- Password Protect / Unlock, Find and Redact PII, Redact, Flatten
- Privacy Inspector, Privacy Risk Scanner, Document Integrity, PDF Workflows
- `/privacy` and `/about` match actual local processing
- `/tools/merge-pdf` shows the working tool above FAQs; title is unique
- `/workspace#merge-pdf` is `noindex`
- `/sitemap.xml` lists completed tools only
- `/robots.txt` disallows `/workspace` and `/offline`
- Production service worker registers and does not cache `application/pdf`

## Comparison and visual overlays

- Compare PDF: choose original/revised PDFs, inspect synchronized previews and shared page/zoom controls, run a text comparison, and review added/removed words, page-count differences and changed page dimensions
- Insert a cover or a middle page, then remove a different page. Confirm each addition/removal has one preview, later matches show their actual original and revised page numbers, and a nearby edit still shows its word diff.
- Insert a scanned cover before distinct image-only pages. Check that the cover appears as added and the later thumbnails line up. For repeated forms, correct an uncertain match, check both previews and page counts, then reset the automatic matches. Textless pairs continue to show Text not checked.
- Exercise comparison cancellation and file replacement without stale results or an uncaught browser error; oversized inputs show the declared 200-page / 50 MB limit
- Annotate and Sign PDF: add/edit/remove text, highlights and image overlays on multiple pages, undo changes, place drawn/typed/uploaded visual signatures, then review the exported preview and download
- Check overlay placement on rotated/cropped pages, numeric placement without a pointer, mobile drawing, and invalid/oversized images; Latin text exports and unsupported text scripts produce a clear message or can be supplied as an image
- Reopen annotation output and confirm original text remains selectable/extractable; overlays are labelled as additions rather than redaction, visual signatures are distinguished from certificate signing, and existing-signature invalidation is disclosed

## Privacy and headers

- Response includes Content-Security-Policy with a nonce and `connect-src 'self'`
- No document IndexedDB or localStorage keys after a merge
- Staging logs do not contain filenames, PDF bytes, or passwords
- Workspace and public tool pages hydrate without uncaught browser errors; privacy diagnostics are optional when browser APIs are unavailable
- Privacy and offline checks shows sanitized request categories and an independent DevTools guide, with no upload-byte proof claim
- Prepare offline saves and verifies all app chunks, fonts and workers; English OCR is optional
- Check saved assets catches missing/corrupted assets and connected version changes; retry repairs the package and failed preparation keeps the previous completed package
- Fresh offline reload followed by inspection, sanitization, native/scanned PII review, OCR, redaction, checks/report download completes with browser-context network blocking
- Batch isolated failure/retry, conversion and compression complete offline; no document content enters Cache Storage, IndexedDB, localStorage or sessionStorage
- Every browser test applies the shared same-origin request allowlist and fails on unexpected methods, payloads, paths, query strings or WebSockets

## Sign-off

Staging origin:  
Git revision:  
Date:  
Accepted by:
