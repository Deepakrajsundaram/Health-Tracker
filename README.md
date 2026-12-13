# Deepak's Health Reports — Milestone 3

Local-first health report library with automatic date and laboratory result extraction.

## Included
- Four main tabs: Dashboard, Markers, Upload, Settings.
- Upload PDF, scanned PDF, JPG and PNG reports.
- Extract text from PDFs with PDF.js; use Tesseract.js OCR for scanned pages and images.
- Automatically detect collection, received and reported dates. The health timeline uses collection date first, then reported date, then received date.
- Detect laboratory test names, values, units, reference ranges, methods and source page.
- Review and edit extracted values before importing results into marker history. Low-confidence rows are not selected by default.
- Preserve repeated marker rows from the same report and flag them for comparison.
- Store original report files and verified results locally in IndexedDB, linked by report ID.
- Re-extract previously saved reports from the Reports Library.
- Browse, search, pin and unpin markers; graphs appear only in a marker detail view and only when numeric history exists.
- View, download and delete original reports. Deleting a report leaves its result rows in marker history.
- Cache versioning and manual refresh; cache recovery does not clear IndexedDB.

## Deploy
Upload the contents of this folder directly to the GitHub Pages repository root. Keep `index.html` at the root.

## Dependencies and connectivity
PDF.js 4.10.38 and Tesseract.js 5.1.1 are loaded from pinned jsDelivr URLs when extraction is first used. An internet connection is required for the first extraction unless the browser already has the libraries cached. Extracted results and uploaded files are stored locally; they are not sent to a server.

## Test commands
- `npm run check` — syntax checks and a sanitised 10-row parser fixture regression.
- `node tests/parser-regression.mjs /path/to/extracted-report.txt` — run the parser against extracted report text.
- `node tests/pdf-layout-regression.mjs /path/to/pdf-text-spans.json` — run PDF-position reconstruction and parser regression against positioned text items. The full source report and patient data are not included in this repository.

## Known limitations
- Laboratory PDFs vary by provider. Always verify extracted rows against the source PDF before importing.
- Date extraction currently establishes a document-level timeline date. If one file contains multiple distinct collection dates for different panels, check the date on each result before confirming.
- A full Safari end-to-end interaction test has not been completed in the build environment.
- JSON backup/restore is not part of this milestone.
