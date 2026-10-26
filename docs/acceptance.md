# Staging acceptance checklist

Run this on a staging origin that uses HTTPS and a production `next start` (or equivalent) build. Mark each item only after a human or automated check.

## Browsers

- Chromium (current Chrome or Edge), desktop and a ~375px phone width
- Firefox, desktop
- WebKit / Safari, desktop (iOS Safari if a device is available)

Automated coverage: Playwright projects `chromium`, `firefox`, and `webkit`. WebKit offline service-worker reload is skipped on Windows; Chromium and Firefox cover that path.

## Smoke

- Home loads, no horizontal overflow at 375px, mobile menu opens from the keyboard
- All tools directory search and category hash filters
- Merge PDF: add two files, merge, download, no document POST
- Private Recipes: drop two PDFs, merge then page numbers, optional opt-in settings save (no PDF or password in localStorage)
- Split PDF range ZIP and Organize PDF save
- Images to PDF, PDF to Images, PDF to Word/Excel/PowerPoint/HTML
- Scan Document (camera + on-device OCR)
- Rotate PDF, Remove Metadata, View Metadata, Extract Text (OCR empty pages)
- Password Protect / Unlock, Find and Redact PII, Redact, Flatten
- Privacy Inspector, Privacy Risk Scanner, Document Integrity, Private Recipes
- Password Protect / Unlock, Find and Redact PII, Redact, Flatten
- `/privacy` and `/about` match actual local processing
- `/tools/merge-pdf` shows the working tool above FAQs; title is unique
- `/workspace#merge-pdf` is `noindex`
- `/sitemap.xml` lists completed tools only
- `/robots.txt` disallows `/workspace` and `/offline`
- Production service worker registers and does not cache `application/pdf`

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
