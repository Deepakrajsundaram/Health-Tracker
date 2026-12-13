const pages = ['dashboard', 'reports', 'markers', 'settings'];
export function initNavigation() {
  document.querySelectorAll('[data-nav]').forEach(button => {
    button.addEventListener('click', () => navigate(button.dataset.nav));
  });
  function navigate(name) {
    if (!pages.includes(name)) return;
    pages.forEach(page => {
      document.getElementById(`page-${page}`)?.classList.toggle('active', page === name);
    });
    document.querySelectorAll('.nav-item').forEach(item => {
      const active = item.dataset.nav === name;
      item.classList.toggle('active', active);
      if (active) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    history.replaceState(null, '', `#${name}`);
    document.getElementById('main-content')?.focus({ preventScroll: true });
  }
  const initial = location.hash.slice(1);
  navigate(pages.includes(initial) ? initial : 'dashboard');
  window.addEventListener('hashchange', () => {
    const name = location.hash.slice(1);
    if (pages.includes(name)) navigate(name);
  });
}
