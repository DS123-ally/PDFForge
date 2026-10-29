# Local processing safeguards and benchmarks

PDFForge checks files before processing and runs one heavy processing or preflight job at a time per browser tab. The queue shows the active kind of work and waiting count without retaining document names or contents. Visible previews still render separately, using their existing thumbnail queue and bounded canvases.

File selection uses a dedicated, cancellable worker with a 60-second timeout. Checks include PDF page count and dimensions, declared indirect image resources, PNG/JPEG dimensions, and Office ZIP directory expansion sizes. The selection panel reports page count, encoded size, largest declared image, and an estimated working budget. Operation-specific estimates are checked again when a job starts.

| Browser-reported device memory     | Estimated working budget | Output budget | Canvas pixels | Declared image pixels |
| ---------------------------------- | -----------------------: | ------------: | ------------: | --------------------: |
| Up to 4 GiB                        |                  128 MiB |        64 MiB |     4 million |            16 million |
| Unavailable or between 4 and 8 GiB |                  256 MiB |       128 MiB |     8 million |            32 million |
| At least 8 GiB                     |                  512 MiB |       192 MiB |     8 million |            32 million |

Canvas edges are capped at 4096 pixels. Selection allows at most 200 files and jobs at most 2000 pages. Existing stricter tool limits still apply, including comparison (200 pages per PDF), repair (400 rebuild or 80 picture pages), crop picture mode (80 selected pages), and Word layout conversion (120 output pages). Encoded uploads also retain each tool's size limit. Oversized jobs receive an explanation and suggestions to split, resize, simplify, or choose fewer files.

These are conservative allocation budgets, **not measured free RAM or guarantees that arbitrary files will succeed**. Estimates account for encoded copies, declared image dimensions, bounded canvas buffers, Office expansion, and fixed processing/OCR overhead. Browsers may omit device memory and heap information. PDF inline images, unusual resource structures, decompression behavior, fonts, decoder internals, native allocations and other tabs cannot be fully predicted. Protected PDFs have unknown internal dimensions until unlocked. Preflight parses PDF structure before inspecting resources, so a hostile or extremely complex file can exceed an estimate inside the worker. Worker termination limits time and isolates UI work; it cannot impose an operating-system memory ceiling.

Compression, crop, repair, image export, Office/PDF conversion, text extraction, privacy inspection, redaction, OCR, comparison, annotation export, scan PDF creation and recipes use the shared processing queue. Page loops yield and check cancellation; PDF.js render tasks can be cancelled directly. Worker jobs terminate their worker. A cancelled job's result is discarded, and retry starts from the selected files. A lease stays held until in-flight local work actually settles, including the DOM-canvas recipe fallback. Some library parsing, encoding and OCR calls may finish before cancellation settles. The interface says that resources are being released during this interval. Selecting another document or clearing temporary data also cancels the active operation.

Raster operations fit pages to the canvas budget. Compression/crop/repair report reduced rendering resolution; image exports record the actual scale. Required redaction output checks retain their requested resolution: if that exceeds the budget, the check is unavailable and the output requires review. A smaller render is never presented as a successful check at the original resolution.

Run the repeatable browser benchmark against a fresh production build:

```powershell
npm run build
npm run benchmark
```

The suite uses one Playwright worker, Chromium/Firefox/WebKit, a desktop viewport and synthetic deterministic files: 120 native-text pages, 12 scanned pages with distinct seeded images, 20 mixed/rotated pages, a malformed PDF and an image with excessive declared dimensions. It verifies preflight and merge output page counts, bounded rejection, and cancellation followed by a successful picture-compression retry. Input SHA-256 values identify fixture versions. All processing remains local; browser tests also enforce the same-origin asset allowlist and fail on uncaught runtime/hydration errors.

Reports are written to ignored `benchmark-results/*.json`, `summary.json`, and `summary.md`. They include browser versions, host OS/logical CPU count/rounded RAM, page/input/output sizes, preflight/processing/rejection/cancellation times, animation frame gaps and available renderer JS heap samples. Heap samples **exclude worker heaps, canvases and native/process memory**; Firefox/WebKit generally report them as unavailable. Frame gaps indicate observed UI stalls, including browser scheduling; they are not a universal responsiveness guarantee. Run several repetitions on a quiet machine to compare changes; there is no universal speed assertion.

Measured on 29 October 2026 (Asia/Kolkata), Windows 10.0.26300, 12 logical CPUs, 16 GiB RAM, Node 24.19.0 and a 1280 × 720 viewport. Browser versions: Chromium 153.0.8010.12, Firefox 155.0, WebKit 26.6. All 15 scenarios passed on the production build. Each merge combines two copies of the named fixture, so the page totals below are the resulting job sizes.

| Browser  | Job           | Pages | Total input bytes | Preflight ms | Processing ms |
| -------- | ------------- | ----: | ----------------: | -----------: | ------------: |
| Chromium | Native text   |   240 |           200,400 |        1,011 |           566 |
| Chromium | Scanned       |    24 |         3,396,694 |          684 |           357 |
| Chromium | Mixed/rotated |    40 |         2,846,818 |          633 |           376 |
| Firefox  | Native text   |   240 |           200,400 |        1,994 |           883 |
| Firefox  | Scanned       |    24 |         3,396,694 |          743 |           845 |
| Firefox  | Mixed/rotated |    40 |         2,846,818 |          692 |           566 |
| WebKit   | Native text   |   240 |           200,400 |          634 |         1,530 |
| WebKit   | Scanned       |    24 |         3,396,694 |          831 |         1,484 |
| WebKit   | Mixed/rotated |    40 |         2,846,818 |          675 |         1,561 |

Cancelling 12-page picture compression settled in 151 ms / 262 ms / 1,352 ms in Chromium / Firefox / WebKit respectively; retry completed in 954 ms / 1,320 ms / 4,334 ms. Malformed-PDF rejection took 206 ms / 458 ms / 398 ms. Maximum sampled animation-frame gaps across these runs were 696 ms / 139 ms / 309 ms, so startup/rendering can still produce visible pauses. Chromium's sampled renderer heap reached 45.2 MiB; worker/canvas/native memory was not measured. Firefox/WebKit heap samples were unavailable.

These fixtures establish tested examples, not a maximum supported document size. They do not validate 100 MiB inputs or guarantee success up to the encoded upload limit. Production capacity depends on document structure and the device; use smaller batches for complex scans. The raw JSON records and full measurement table are regenerated locally by `npm run benchmark`.
