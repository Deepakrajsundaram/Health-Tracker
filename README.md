# Deepak's Health Reports — Milestone 2

Mobile-first local report library and marker pinning foundation.

## Included
- Four tabs: Dashboard, Markers, Upload, Settings.
- Local report storage in IndexedDB as Blob/File data, with editable report date.
- Reports Library: search, view, download, and delete original files.
- Starter marker catalogue, category filtering, search, pin/unpin.
- Pinned markers appear on Dashboard.
- Marker detail view intentionally shows no fabricated graph data; verified result extraction is a later milestone.
- Cache versioning and manual app refresh that does not delete IndexedDB.

## Deploy
Upload the contents of this folder into the repository root. Keep `index.html` at the root.

## Current limitation
This milestone stores dated original documents. It does not yet extract lab values from PDF/OCR, build result histories, or provide JSON backup/restore. Those are separate milestones.
