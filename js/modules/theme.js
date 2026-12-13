import { getSetting, setSetting } from '../database/db.js';
const root = document.documentElement;
function systemTheme() { return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; }
function apply(theme) {
  const actual = theme === 'system' ? systemTheme() : theme;
  root.classList.toggle('light', actual === 'light');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = actual === 'light' ? '#f3f6f8' : '#101c32';
  document.getElementById('theme-select').value = theme;
}
export async function initTheme() {
  const saved = await getSetting('theme');
  const theme = ['dark', 'light', 'system'].includes(saved) ? saved : 'dark';
  apply(theme);
  document.getElementById('theme-select').addEventListener('change', async event => {
    apply(event.target.value);
    await setSetting('theme', event.target.value);
  });
  document.getElementById('theme-toggle').addEventListener('click', async () => {
    const next = root.classList.contains('light') ? 'dark' : 'light';
    apply(next);
    await setSetting('theme', next);
  });
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', async () => {
    if ((await getSetting('theme')) === 'system') apply('system');
  });
}
