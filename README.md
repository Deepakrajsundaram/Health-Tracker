# My Health Tracker — Foundation milestone

This is the clean foundation for the local-first Personal Health Tracker.

## Included in this milestone
- Responsive application shell and bottom navigation.
- Dark/light/system theme preference persisted in IndexedDB.
- IndexedDB database version 1 with stores for reports, markers, results, settings and metadata.
- Dashboard counts read from IndexedDB.
- Basic PWA manifest and service-worker offline shell.

## Not implemented yet
Report upload, PDF/OCR extraction, result review/save screens, marker trend charts, JSON backup/restore and CSV export are deliberately deferred to later tested milestones.

## Privacy and storage
Health data is designed to remain in the browser's IndexedDB. GitHub Pages serves static application files only. Clearing browser site data can erase local health records. Manual backup/restore is a required later milestone before production use.

## Deploy
Upload the *contents* of this folder to the root of the existing GitHub repository. `index.html` must be at the repository root. Commit and wait for GitHub Pages to publish.

## Local development
Serve this folder over HTTP (for example, `python3 -m http.server 8000`) and open `http://localhost:8000`. ES modules and service workers should be tested over HTTP/HTTPS, not by opening `index.html` as a `file://` URL.
