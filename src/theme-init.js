// Inlined before styles by Vite so a saved dark theme is applied before paint.
(() => {
  const key = "manabo-theme-v1";
  const root = document.documentElement;
  function readTheme() {
    try {
      return localStorage.getItem(key) === "dark" ? "dark" : "light";
    } catch { return "light"; }
  }
  root.dataset.theme = readTheme();
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) root.dataset.theme = readTheme();
  });
  document.addEventListener("click", event => {
    const button = event.target.closest?.("[data-theme-toggle]");
    if (!button) return;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    button.textContent = next === "dark" ? "라이트모드로 전환" : "다크모드로 전환";
    try { localStorage.setItem(key, next); } catch { /* Keep the current page usable. */ }
  });
})();
