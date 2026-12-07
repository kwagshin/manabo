// Inlined by Vite before paint on learning pages. A static check: it keeps casual visitors on the
// guide, but the page HTML, data JSON and images stay reachable to anyone who requests them directly.
// A browser that blocks storage could never keep the code, so it is let through rather than locked out.
(() => {
  try { if (localStorage.getItem("__ACCESS_KEY__") === "__ACCESS_HASH__") return; } catch { return; }
  document.documentElement.style.display = "none";
  location.replace("/guide/?next=" + encodeURIComponent(location.pathname + location.search + location.hash));
})();
