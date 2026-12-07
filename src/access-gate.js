// Inlined by Vite before paint on learning pages. A static check: it keeps casual visitors on the
// guide, but the page HTML, data JSON and images stay reachable to anyone who requests them directly.
// The guide keeps the code in localStorage, or in a cookie when localStorage is full. A browser that
// blocks storage could never keep the code, so it is let through rather than locked out.
// src/guide.js admits a device by the same rule.
(() => {
  try { if (localStorage.getItem("__ACCESS_KEY__") === "__ACCESS_HASH__") return; } catch { return; }
  if (document.cookie.split("; ").includes("__ACCESS_KEY__=__ACCESS_HASH__")) return;
  document.documentElement.style.display = "none";
  location.replace("/guide/?next=" + encodeURIComponent(location.pathname + location.search + location.hash));
})();
