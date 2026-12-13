import { openDatabase } from './database/db.js';
import { initNavigation } from './modules/navigation.js';
import { initTheme } from './modules/theme.js';
import { refreshDashboard } from './modules/dashboard.js';

async function start() {
  const status = document.getElementById('database-status');
  const tag = document.getElementById('database-status-tag');
  try {
    await openDatabase();
    status.textContent = 'IndexedDB is available and initialised in this browser.';
    tag.textContent = 'Ready';
    tag.classList.add('ready');
    initNavigation();
    await initTheme();
    await refreshDashboard();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(error => console.warn('Offline support could not be registered:', error));
    }
  } catch (error) {
    console.error('Application initialisation failed:', error);
    status.textContent = error.message || 'Local database could not be initialised.';
    tag.textContent = 'Error';
    document.getElementById('app-message').textContent = 'Application initialisation failed. Check browser storage settings.';
  }
}
start();
