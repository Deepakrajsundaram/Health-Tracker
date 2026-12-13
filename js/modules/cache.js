export function initCacheRecovery() {
  const button = document.getElementById('refresh-app');
  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = 'Refreshing…';
    try {
      const appRoot = new URL('./', location.href);
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        const appRegistrations = registrations.filter(registration => registration.scope === appRoot.href);
        await Promise.all(appRegistrations.map(registration => registration.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.filter(key => key.startsWith('deepak-health-reports-')).map(key => caches.delete(key)));
      }
      // IndexedDB is intentionally not opened, cleared, or modified by cache recovery.
      const target = new URL(location.href);
      target.searchParams.set('app-refresh', String(Date.now()));
      location.replace(target.href);
    } catch (error) {
      console.error('App refresh failed:', error);
      button.disabled = false;
      button.textContent = 'Refresh app';
      alert(`The app could not clear its cache automatically. Close other tabs for this app and reload Safari. Your saved reports and health data were not intentionally changed. ${error.message}`);
    }
  });
}
