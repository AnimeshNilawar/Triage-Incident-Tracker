const THEME_KEY = 'triage.theme';

// The script in index.html sets the stored theme before the first paint.
export const getTheme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

export function setTheme(theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.dataset.colorMode = theme; // read by the markdown editor and viewer
  localStorage.setItem(THEME_KEY, theme);
}
