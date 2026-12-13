import { getAll, putRecord, putRecords, deleteRecord, deleteWhere } from '../database/db.js';
import { refreshDashboard, makeReportRow } from './dashboard.js';
import { extractFromFile } from '../parsers/pdf-extractor.js';

const CATALOG = [
  ['hba1c','HbA1c','Sugar'],['fasting-glucose','Fasting glucose','Sugar'],['estimated-average-glucose','Estimated average glucose','Sugar'],
  ['total-cholesterol','Total cholesterol','Lipids'],['hdl','HDL cholesterol','Lipids'],['ldl','LDL cholesterol','Lipids'],['triglycerides','Triglycerides','Lipids'],
  ['vitamin-d','Vitamin D','Vitamins'],['vitamin-b12','Vitamin B12','Vitamins'],['alt','ALT','Liver'],['ast','AST','Liver'],
  ['creatinine','Creatinine','Kidney'],['egfr','eGFR','Kidney'],['haemoglobin','Haemoglobin','Blood'],['wbc','White blood cell count','Blood'],
  ['platelets','Platelet count','Blood'],['tsh','TSH','Thyroid'],['crp','C-reactive protein (CRP)','Inflammation']
];
let category = 'All';
let activeReview = null;
let cachedExtraction = null;
let failedExtractionFile = null;

export async function initHealthModules() {
  await seedMarkers();
  const form = document.getElementById('upload-form');
  form.addEventListener('submit', saveReport);
  document.getElementById('report-file').addEventListener('change', () => {
    cachedExtraction = null;
    failedExtractionFile = null;
    const date = document.getElementById('report-date');
    date.value = '';
    date.readOnly = true;
    date.required = false;
    document.getElementById('date-edit-button').hidden = true;
    document.querySelector('label[for=report-date]').textContent = 'Detected report date';
    document.getElementById('date-help').textContent = 'Collection date is preferred; reported date or received date is used only when collection date is unavailable.';
    document.getElementById('upload-form').querySelector('[type=submit]').textContent = 'Extract report & review results';
    setUploadStatus('The report date and marker results will be read from the file after you select Extract and review.');
  });
  document.getElementById('date-edit-button').addEventListener('click', () => {
    const input = document.getElementById('report-date');
    input.readOnly = false;
    input.focus();
    announce('You can now edit the report date. Use this only if the extracted date is incorrect.');
  });
  document.getElementById('report-search').addEventListener('input', renderReports);
  document.getElementById('marker-search').addEventListener('input', renderMarkers);
  document.getElementById('marker-filters').addEventListener('click', event => {
    const button = event.target.closest('[data-category]');
    if (!button) return;
    category = button.dataset.category;
    document.querySelectorAll('.filter-chip').forEach(chip => chip.classList.toggle('active', chip === button));
    renderMarkers();
  });
  document.addEventListener('delete-report', event => removeReport(event.detail));
  document.addEventListener('open-marker', event => showMarker(event.detail));
  document.addEventListener('extract-report', event => reExtractReport(event.detail));
  document.addEventListener('open-report', event => openOriginalReport(event.detail));
  document.getElementById('confirm-results').addEventListener('click', confirmResults);
  document.getElementById('cancel-review').addEventListener('click', () => document.getElementById('review-dialog').close());
  await renderReports();
  await renderMarkers();
}

async function seedMarkers() {
  const existing = await getAll('markers');
  const ids = new Set(existing.map(marker => marker.id));
  for (const [id, name, group] of CATALOG) {
    if (!ids.has(id)) await putRecord('markers', { id, name, category: group, pinned: false });
  }
}

async function saveReport(event) {
  event.preventDefault();
  const input = document.getElementById('report-file');
  const file = input.files?.[0];
  if (!file) return announce('Choose a PDF or image report first.');
  const button = event.submitter || event.target.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    if (failedExtractionFile === file) {
      await saveOriginalOnly(file, event.target);
      return;
    }
    let extracted;
    if (cachedExtraction?.file === file) extracted = cachedExtraction.data;
    else {
      setUploadStatus('Preparing your report for local extraction…');
      extracted = await extractFromFile(file, progress => setUploadStatus(progress.message));
      cachedExtraction = { file, data: extracted };
    }
    const dateInput = document.getElementById('report-date');
    const autoDate = extracted.metadata.reportDate;
    if (autoDate && dateInput.readOnly) dateInput.value = autoDate;
    if (autoDate) {
      document.querySelector('label[for=report-date]').textContent = extracted.metadata.dateSource === 'collection' ? 'Detected collection date' : `Detected ${extracted.metadata.dateSource || 'report'} date`;
      document.getElementById('date-edit-button').hidden = false;
      document.getElementById('date-help').textContent = `Automatically detected from the report (${extracted.metadata.dateSource || 'date field'}). You can edit it if the PDF contains an incorrect date.`;
    }
    const reportDate = dateInput.value || autoDate;
    if (!reportDate) {
      document.querySelector('label[for=report-date]').textContent = 'Report date (manual fallback)';
      dateInput.readOnly = false;
      dateInput.required = true;
      document.getElementById('date-edit-button').hidden = false;
      document.getElementById('date-help').textContent = 'The document did not contain a readable collection/report date. Enter it here as a one-time fallback.';
      setUploadStatus('No collection or report date could be detected. Enter a date once as a fallback, then continue.');
      dateInput.focus();
      return;
    }
    const name = document.getElementById('report-name').value.trim() || file.name.replace(/\.[^.]+$/, '');
    const existingId = makeId();
    const report = {
      id: existingId,
      name,
      fileName: file.name,
      type: file.type || 'application/octet-stream',
      size: file.size,
      reportDate,
      collectionDate: extracted.metadata.collectionDate || null,
      receivedDate: extracted.metadata.receivedDate || null,
      reportedDate: extracted.metadata.reportedDate || null,
      dateSource: extracted.metadata.reportDate ? (dateInput.value === extracted.metadata.reportDate ? extracted.metadata.dateSource : 'user-corrected') : 'manual-fallback',
      uploadedAt: new Date().toISOString(),
      labName: extracted.metadata.labName || '',
      extractionMode: extracted.extractionMode,
      extractionStatus: extracted.results.length ? 'review_pending' : 'no_results',
      extractedCount: extracted.results.length,
      warnings: extracted.warnings || [],
      blob: file
    };
    await putRecord('reports', report);
    if (!extracted.results.length) {
      await renderReports();
      await refreshDashboard();
      event.target.reset();
      resetUploadControls();
      cachedExtraction = null;
      failedExtractionFile = null;
      setUploadStatus('The original report was saved, but no result rows were identified. It remains available in your Reports Library.');
      announce('Original report saved. No marker results were identified.');
      return;
    }
    activeReview = { report, extracted };
    renderReview(report, extracted);
    event.target.reset();
    document.getElementById('report-date').required = false;
    document.getElementById('report-date').readOnly = true;
    document.getElementById('date-edit-button').hidden = true;
    event.target.querySelector('[type=submit]').textContent = 'Extract report & review results';
    cachedExtraction = null;
    failedExtractionFile = null;
    await renderReports();
    await refreshDashboard();
    setUploadStatus(`Detected ${extracted.results.length} result rows. Review them before importing into your marker history.`);
    document.getElementById('review-dialog').showModal();
  } catch (error) {
    console.error('Report extraction failed:', error);
    const keepOriginal = confirm(`Automatic extraction could not read this report: ${error.message}\n\nSave the original file only for now? You can retry extraction later from the Reports Library.`);
    if (keepOriginal) {
      failedExtractionFile = file;
      const dateInput = document.getElementById('report-date');
      document.querySelector('label[for=report-date]').textContent = 'Report date (manual fallback)';
      dateInput.readOnly = false;
      dateInput.required = true;
      document.getElementById('date-edit-button').hidden = false;
      setUploadStatus('Original-only fallback selected. Enter the report date only because automatic extraction failed, then press Save original without extraction.');
      button.textContent = 'Save original without extraction';
      dateInput.focus();
    } else {
      setUploadStatus(`Could not extract this file: ${error.message}. The file has not been saved.`);
    }
    announce(`Report extraction failed: ${error.message}`);
  } finally {
    button.disabled = false;
  }
}

async function saveOriginalOnly(file, form) {
  const dateInput = document.getElementById('report-date');
  if (!dateInput.value) {
    dateInput.readOnly = false;
    dateInput.required = true;
    document.getElementById('date-edit-button').hidden = false;
    setUploadStatus('Enter the report date to save this original-only fallback.');
    dateInput.focus();
    return;
  }
  const name = document.getElementById('report-name').value.trim() || file.name.replace(/\.[^.]+$/, '');
  const report = {
    id: makeId(), name, fileName: file.name, type: file.type || 'application/octet-stream', size: file.size,
    reportDate: dateInput.value, collectionDate: null, receivedDate: null, reportedDate: null,
    dateSource: 'manual-fallback-after-extraction-error', uploadedAt: new Date().toISOString(),
    extractionMode: 'not-extracted', extractionStatus: 'failed', extractedCount: 0, blob: file
  };
  await putRecord('reports', report);
  form.reset();
  resetUploadControls();
  cachedExtraction = null;
  failedExtractionFile = null;
  await renderReports();
  await refreshDashboard();
  setUploadStatus('Original report saved. Marker extraction can be retried from the Reports Library.');
  announce('Original report saved without extracted results.');
}

function renderReview(report, extracted) {
  const meta = extracted.metadata;
  const dateText = [
    meta.collectionDate ? `Collected ${formatDate(meta.collectionDate)}` : '',
    meta.reportedDate ? `Reported ${formatDate(meta.reportedDate)}` : ''
  ].filter(Boolean).join(' · ');
  document.getElementById('review-report-info').textContent = `${report.name} · ${dateText || formatDate(report.reportDate)} · ${extracted.results.length} detected rows`;
  const duplicateRows = extracted.results.filter(row => row.duplicateInReport).length;
  document.getElementById('review-warning').hidden = duplicateRows === 0;
  document.getElementById('review-warning').textContent = duplicateRows ? 'Some marker names occur more than once in this report (for example, the same test in a separate calculation panel). Check the original report before confirming duplicate entries.' : '';
  const root = document.getElementById('review-rows');
  root.replaceChildren();
  extracted.results.forEach((result, index) => {
    const row = document.createElement('article');
    row.className = 'review-result';
    row.dataset.index = String(index);
    const confidence = result.confidence === 'high' ? 'High confidence' : result.confidence === 'medium' ? 'Check range' : 'Needs review';
    row.innerHTML = `
      <div class="review-topline">
        <label class="review-select"><input type="checkbox" data-field="include" ${result.include ? 'checked' : ''}><span>Import</span></label>
        <span class="confidence-tag ${result.confidence}">${confidence}</span>
      </div>
      <strong class="review-marker-name">${esc(result.markerName)}</strong>
      <small class="review-original">Report label: ${esc(result.originalName)} · Page ${result.sourcePage}</small>
      <div class="review-inputs">
        <label>Result<input data-field="value" type="text" inputmode="decimal" value="${esc(String(result.value))}" autocomplete="off"></label>
        <label>Unit<input data-field="unit" type="text" value="${esc(result.unit)}" autocomplete="off"></label>
      </div>
      <div class="review-reference">Reference: ${esc(result.referenceRange || 'Not stated')} · ${esc(result.method || 'Method not stated')}</div>`;
    root.append(row);
  });
  document.getElementById('review-dialog').dataset.reportId = report.id;
}

async function confirmResults() {
  if (!activeReview) return;
  const report = activeReview.report;
  const extracted = activeReview.extracted;
  const rows = [...document.querySelectorAll('.review-result')];
  const selected = rows.filter(row => row.querySelector('[data-field="include"]').checked).map(row => {
    const source = extracted.results[Number(row.dataset.index)];
    const rawValue = row.querySelector('[data-field="value"]').value.trim();
    const unit = row.querySelector('[data-field="unit"]').value.trim();
    const numeric = /^[-+]?\d[\d,]*(?:\.\d+)?$/.test(rawValue);
    return {
      id: makeId(), reportId: report.id, markerId: source.markerId, markerName: source.markerName,
      category: source.category, originalName: source.originalName, value: numeric ? Number(rawValue.replace(/,/g, '')) : rawValue,
      unit, referenceRange: source.referenceRange, method: source.method, reportDate: report.reportDate,
      collectionDate: report.collectionDate, reportedDate: report.reportedDate, sourcePage: source.sourcePage,
      sourceLine: source.sourceLine, confidence: source.confidence, duplicateInReport: source.duplicateInReport,
      createdAt: new Date().toISOString()
    };
  }).filter(row => row.value !== '');
  const button = document.getElementById('confirm-results');
  button.disabled = true;
  try {
    const existing = await getAll('markers');
    const markerMap = new Map(existing.map(marker => [marker.id, marker]));
    const newMarkers = [];
    for (const result of selected) {
      if (!markerMap.has(result.markerId)) {
        const marker = { id: result.markerId, name: result.markerName, category: result.category || 'Other', pinned: false };
        markerMap.set(marker.id, marker);
        newMarkers.push(marker);
      }
    }
    // Re-importing a report replaces only that report's result rows, not other reports or history.
    await deleteWhere('results', result => result.reportId === report.id);
    if (newMarkers.length) await putRecords('markers', newMarkers);
    if (selected.length) await putRecords('results', selected);
    await putRecord('reports', { ...report, extractionStatus: 'reviewed', extractedCount: selected.length, reviewedAt: new Date().toISOString() });
    document.getElementById('review-dialog').close();
    activeReview = null;
    await renderReports();
    await renderMarkers();
    await refreshDashboard();
    setUploadStatus(`${selected.length} verified result rows saved from ${report.name}.`);
    announce(`${selected.length} marker results saved.`);
  } catch (error) {
    console.error('Could not save reviewed results:', error);
    announce(`Could not save results: ${error.message}`);
    alert(`Could not save extracted results: ${error.message}`);
  } finally {
    button.disabled = false;
  }
}

async function reExtractReport(reportId) {
  const report = (await getAll('reports')).find(item => item.id === reportId);
  if (!report) return;
  const buttonStatus = document.getElementById('upload-status');
  try {
    setUploadStatus(`Re-reading ${report.name}…`);
    const sourceFile = report.blob?.name ? report.blob : new File([report.blob], report.fileName || 'saved-report.pdf', { type: report.type || report.blob?.type || 'application/pdf' });
    const extracted = await extractFromFile(sourceFile, progress => setUploadStatus(progress.message));
    const date = extracted.metadata.reportDate || report.reportDate;
    const updated = {
      ...report,
      reportDate: date,
      collectionDate: extracted.metadata.collectionDate || report.collectionDate || null,
      receivedDate: extracted.metadata.receivedDate || report.receivedDate || null,
      reportedDate: extracted.metadata.reportedDate || report.reportedDate || null,
      dateSource: extracted.metadata.dateSource || report.dateSource || 'previously-saved',
      labName: extracted.metadata.labName || report.labName || '',
      extractionMode: extracted.extractionMode,
      extractionStatus: extracted.results.length ? 'review_pending' : 'no_results',
      extractedCount: extracted.results.length,
      warnings: extracted.warnings || []
    };
    await putRecord('reports', updated);
    if (!extracted.results.length) {
      await renderReports();
      setUploadStatus('The original file remains saved, but no result rows were identified.');
      return;
    }
    activeReview = { report: updated, extracted };
    renderReview(updated, extracted);
    await renderReports();
    document.getElementById('review-dialog').showModal();
  } catch (error) {
    console.error('Re-extraction failed:', error);
    setUploadStatus(`Could not re-extract this report: ${error.message}`);
  }
}

async function renderReports() {
  const reports = await getAll('reports');
  reports.sort((a, b) => String(b.reportDate || '').localeCompare(String(a.reportDate || '')));
  const query = document.getElementById('report-search').value.trim().toLowerCase();
  const filtered = reports.filter(report => `${report.name} ${report.fileName} ${report.reportDate || ''} ${report.labName || ''}`.toLowerCase().includes(query));
  document.getElementById('library-count').textContent = `${reports.length} report${reports.length === 1 ? '' : 's'}`;
  const list = document.getElementById('report-library');
  list.replaceChildren();
  if (!filtered.length) {
    list.textContent = reports.length ? 'No matching reports.' : 'No reports saved yet.';
    return;
  }
  const resultRows = await getAll('results');
  filtered.forEach(report => list.append(makeReportRow(report, true, resultRows.filter(result => result.reportId === report.id).length)));
}

async function removeReport(id) {
  const related = (await getAll('results')).filter(result => result.reportId === id).length;
  const message = related
    ? `Delete the original file? ${related} extracted results will remain in marker history, but their source PDF will no longer be available.`
    : 'Delete this original report file?';
  if (!confirm(message)) return;
  await deleteRecord('reports', id);
  await renderReports();
  await refreshDashboard();
  announce('Original report deleted.');
}

async function renderMarkers() {
  const all = await getAll('markers');
  const results = await getAll('results');
  const query = document.getElementById('marker-search').value.trim().toLowerCase();
  const list = document.getElementById('marker-list');
  list.replaceChildren();
  const filtered = all.filter(marker => (category === 'All' || marker.category === category) && `${marker.name} ${marker.category}`.toLowerCase().includes(query)).sort((a, b) => a.name.localeCompare(b.name));
  for (const marker of filtered) {
    const history = results.filter(result => result.markerId === marker.id).sort((a, b) => b.reportDate.localeCompare(a.reportDate));
    const newest = history[0];
    const row = document.createElement('article');
    row.className = 'marker-row';
    row.innerHTML = `<button class="marker-open"><span class="marker-name">${esc(marker.name)}</span><small>${esc(marker.category)} · ${newest ? `${esc(String(newest.value))} ${esc(newest.unit || '')} · ${esc(formatDate(newest.reportDate))}` : 'No extracted result yet'}</small></button><button class="pin-button ${marker.pinned ? 'pinned' : ''}" aria-label="${marker.pinned ? 'Unpin' : 'Pin'} ${esc(marker.name)}">${marker.pinned ? '★ Pinned' : '☆ Pin'}</button>`;
    row.querySelector('.marker-open').addEventListener('click', () => showMarker(marker.id));
    row.querySelector('.pin-button').addEventListener('click', async () => {
      await putRecord('markers', { ...marker, pinned: !marker.pinned });
      await renderMarkers();
      await refreshDashboard();
    });
    list.append(row);
  }
  if (!filtered.length) list.textContent = 'No markers match your search.';
}

async function showMarker(id) {
  const markers = await getAll('markers');
  const marker = markers.find(item => item.id === id);
  if (!marker) return;
  const results = (await getAll('results')).filter(result => result.markerId === id).sort((a, b) => a.reportDate.localeCompare(b.reportDate) || a.sourcePage - b.sourcePage);
  const reports = await getAll('reports');
  const numeric = results.filter(result => Number.isFinite(Number(result.value)) && result.value !== '').map(result => ({ ...result, numericValue: Number(result.value) }));
  const duplicates = duplicateDateGroups(results);
  const chart = numeric.length >= 2 ? makeTrendSvg(numeric) : '<p class="muted">A graph will appear after at least two numeric, dated results have been verified.</p>';
  const detail = document.getElementById('marker-detail');
  detail.innerHTML = `
    <p class="eyebrow">${esc(marker.category)}</p>
    <h2>${esc(marker.name)}</h2>
    <p class="muted">${results.length} recorded result${results.length === 1 ? '' : 's'} · ${marker.pinned ? 'Pinned to dashboard' : 'Not pinned'}</p>
    ${duplicates ? `<div class="notice compact-notice">More than one result for this marker shares a report date. Compare the source pages before deciding which value to use for interpretation.</div>` : ''}
    <section class="marker-chart-panel"><h3>Historical trend</h3>${chart}</section>
    <h3>Recorded results</h3>
    ${results.length ? results.slice().reverse().map(result => {
      const report = reports.find(item => item.id === result.reportId);
      return `<div class="history-row"><strong>${esc(String(result.value))} ${esc(result.unit || '')}</strong><span>${esc(formatDate(result.reportDate))}</span><small>${esc(result.originalName || marker.name)} · ${esc(report?.name || 'Source report unavailable')} · PDF page ${esc(String(result.sourcePage || '—'))}</small>${report ? `<button class="history-source" data-report-id="${esc(report.id)}">Open source report</button>` : ''}<small>Reference: ${esc(result.referenceRange || 'Not stated')}</small></div>`;
    }).join('') : '<p class="muted">No results have been verified for this marker yet.</p>'}`;
  detail.querySelectorAll('[data-report-id]').forEach(button => button.addEventListener('click', () => openOriginalReport(button.dataset.reportId)));
  document.getElementById('marker-dialog').showModal();
}

function duplicateDateGroups(results) {
  const map = new Map();
  results.forEach(result => map.set(result.reportDate, (map.get(result.reportDate) || 0) + 1));
  return [...map.values()].some(count => count > 1);
}

function makeTrendSvg(results) {
  const width = 760, height = 230, left = 48, right = 18, top = 18, bottom = 42;
  const values = results.map(result => result.numericValue);
  const min = Math.min(...values), max = Math.max(...values);
  const pad = (max - min) * 0.16 || Math.max(Math.abs(max) * 0.06, 1);
  const low = min - pad, high = max + pad;
  const x = index => left + (results.length === 1 ? 0 : index * (width - left - right) / (results.length - 1));
  const y = value => top + (high - value) * (height - top - bottom) / (high - low);
  const points = results.map((result, index) => `${x(index)},${y(result.numericValue)}`).join(' ');
  const dots = results.map((result, index) => `<circle cx="${x(index)}" cy="${y(result.numericValue)}" r="5" fill="#20b7a7"><title>${esc(formatDate(result.reportDate))}: ${esc(String(result.value))} ${esc(result.unit || '')}</title></circle>`).join('');
  const labels = results.map((result, index) => `<text x="${x(index)}" y="${height - 12}" text-anchor="middle" class="chart-label">${esc(formatDate(result.reportDate, true))}</text>`).join('');
  return `<svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Historical values for ${esc(results[0].markerName)}"><line x1="${left}" y1="${height - bottom}" x2="${width - right}" y2="${height - bottom}" stroke="currentColor" opacity=".25"/><polyline points="${points}" fill="none" stroke="#20b7a7" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>${dots}${labels}</svg>`;
}

async function openOriginalReport(reportId) {
  // Open a blank tab synchronously within the user's click to avoid Safari popup blocking.
  const preview = window.open('about:blank', '_blank');
  const report = (await getAll('reports')).find(item => item.id === reportId);
  if (!report?.blob) { preview?.close(); return announce('The original report file is no longer available.'); }
  const url = URL.createObjectURL(report.blob);
  if (preview) { preview.opener = null; preview.location.href = url; }
  else { announce('Safari blocked the preview tab. Use Download from the Reports Library instead.'); }
  setTimeout(() => URL.revokeObjectURL(url), 120000);
}

function resetUploadControls() {
  const date = document.getElementById('report-date');
  date.required = false;
  date.readOnly = true;
  document.getElementById('date-edit-button').hidden = true;
  document.querySelector('label[for=report-date]').textContent = 'Detected report date';
  document.getElementById('date-help').textContent = 'Collection date is preferred; reported date or received date is used only when collection date is unavailable.';
  document.getElementById('upload-form').querySelector('[type=submit]').textContent = 'Extract report & review results';
}
function setUploadStatus(message) {
  const node = document.getElementById('upload-status');
  if (node) node.textContent = message;
}
function announce(message) { const node = document.getElementById('app-message'); if (node) node.textContent = message; }
function formatDate(value, compact = false) {
  if (!value) return 'Date unavailable';
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleDateString(undefined, compact ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short', year: 'numeric' });
}
function makeId() { return globalThis.crypto?.randomUUID?.() || `r-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`; }
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
