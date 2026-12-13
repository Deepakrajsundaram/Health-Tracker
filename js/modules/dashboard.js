import { getAll } from '../database/db.js';

export async function refreshDashboard() {
  const [reports, markers, results] = await Promise.all([getAll('reports'), getAll('markers'), getAll('results')]);
  const pinned = markers.filter(marker => marker.pinned);
  document.getElementById('report-count').textContent = reports.length;
  document.getElementById('marker-count').textContent = pinned.length;
  const recent = document.getElementById('recent-reports');
  recent.replaceChildren();
  if (!reports.length) recent.textContent = 'No reports saved yet.';
  else {
    reports.sort((a, b) => String(b.reportDate || '').localeCompare(String(a.reportDate || '')));
    reports.slice(0, 3).forEach(report => recent.append(makeReportRow(report, false, results.filter(result => result.reportId === report.id).length)));
  }
  const target = document.getElementById('dashboard-markers');
  target.replaceChildren();
  if (!pinned.length) {
    target.className = 'empty-state';
    target.innerHTML = '<div class="empty-icon">⌁</div><h3>No pinned markers yet</h3><p>Choose markers from the Markers tab to add them here.</p><button class="secondary-button" data-nav="markers">Explore markers</button>';
    target.querySelector('[data-nav]')?.addEventListener('click', () => document.querySelector('[data-nav="markers"].nav-item')?.click());
  } else {
    target.className = 'pinned-grid';
    for (const marker of pinned) {
      const history = results.filter(result => result.markerId === marker.id).sort((a, b) => b.reportDate.localeCompare(a.reportDate) || (b.sourcePage || 0) - (a.sourcePage || 0));
      const latestDate = history[0]?.reportDate;
      const sameDay = history.filter(result => result.reportDate === latestDate);
      const card = document.createElement('button');
      card.className = 'pinned-card';
      const latestValue = sameDay.length > 1 ? 'Multiple results — tap to compare' : history[0] ? `${history[0].value} ${history[0].unit || ''}`.trim() : 'No result yet';
      card.innerHTML = `<span>${escapeHtml(marker.name)}</span><strong>${escapeHtml(latestValue)}</strong><small>${history[0] ? `Latest · ${escapeHtml(formatDate(latestDate))} · Tap for history` : 'Tap to view marker'}</small>`;
      card.addEventListener('click', () => document.dispatchEvent(new CustomEvent('open-marker', { detail: marker.id })));
      target.append(card);
    }
  }
}

export function makeReportRow(report, full = true, resultCount = 0) {
  const row = document.createElement('article');
  row.className = 'report-card';
  const primaryDateLabel = report.dateSource === 'collection' ? 'Collected' : report.dateSource === 'received' ? 'Received' : report.dateSource === 'manual-fallback' || report.dateSource === 'manual-fallback-after-extraction-error' || report.dateSource === 'user-corrected' ? 'Date' : 'Reported';
  const primaryDate = report.reportDate ? `${primaryDateLabel} ${formatDate(report.reportDate)}` : 'Date not identified';
  const reportedDate = report.reportedDate && report.reportedDate !== report.reportDate ? ` · Reported ${formatDate(report.reportedDate)}` : '';
  const date = `${primaryDate}${reportedDate}`;
  const extension = report.type === 'application/pdf' || /\.pdf$/i.test(report.fileName) ? 'PDF' : 'IMG';
  const extractAction = !['reviewed'].includes(report.extractionStatus)
    ? `<button data-action="extract" aria-label="Extract or review marker results">${report.extractionStatus === 'review_pending' ? 'Review' : 'Extract'}</button>`
    : '';
  row.innerHTML = `<div class="file-badge">${extension}</div><div class="report-info"><strong>${escapeHtml(report.name)}</strong><small>${escapeHtml(date)} · ${formatBytes(report.size)} · ${resultCount} results</small></div><div class="report-actions"><button data-action="view" aria-label="View report">View</button><button data-action="download" aria-label="Download report">↓</button>${extractAction}${full ? '<button data-action="delete" aria-label="Delete report">×</button>' : ''}</div>`;
  row.querySelector('[data-action="view"]').addEventListener('click', () => openBlob(report.blob));
  row.querySelector('[data-action="download"]').addEventListener('click', () => downloadBlob(report.blob, report.fileName));
  row.querySelector('[data-action="extract"]')?.addEventListener('click', () => document.dispatchEvent(new CustomEvent('extract-report', { detail: report.id })));
  row.querySelector('[data-action="delete"]')?.addEventListener('click', () => document.dispatchEvent(new CustomEvent('delete-report', { detail: report.id })));
  return row;
}

function openBlob(blob) {
  // Reserve the tab before any asynchronous work so Safari does not block the preview.
  const preview = window.open('about:blank', '_blank');
  const url = URL.createObjectURL(blob);
  if (preview) { preview.opener = null; preview.location.href = url; }
  else {
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = 'health-report'; anchor.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function formatBytes(bytes = 0) { return bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`; }
function formatDate(value) { if (!value) return 'Date unavailable'; const date = new Date(`${value}T12:00:00`); return Number.isNaN(date.valueOf()) ? value : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
