import { getAll } from '../database/db.js';
export async function refreshDashboard() {
  const [reports, markers, results] = await Promise.all([getAll('reports'), getAll('markers'), getAll('results')]);
  document.getElementById('report-count').textContent = reports.length;
  document.getElementById('marker-count').textContent = markers.length;
  document.getElementById('result-count').textContent = results.length;
  const recent = document.getElementById('recent-reports');
  recent.textContent = reports.length ? `${reports.length} report${reports.length === 1 ? '' : 's'} stored on this device.` : 'No reports saved yet.';
}
