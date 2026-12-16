// Inlined before paint. Buyer admission stays local; only reviewer sessions use the server.
(() => {
  const root = document.documentElement;
  function buyer() {
    try { if (localStorage.getItem("__ACCESS_KEY__") === "__ACCESS_HASH__") return true; } catch {}
    try { return document.cookie.split(/;\s*/).includes("__ACCESS_KEY__=__ACCESS_HASH__"); } catch { return false; }
  }
  function deny() {
    if (buyer()) return;
    root.style.visibility = "hidden";
    try { document.cookie = "manabo-review=; Max-Age=0; Path=/"; } catch {}
    location.replace("/?next=" + encodeURIComponent(location.pathname + location.search + location.hash));
  }
  if (buyer()) {
    window.addEventListener("pageshow", e => { if (e.persisted && !buyer()) deny(); });
    return;
  }
  root.style.visibility = "hidden";
  let marker = false;
  try { marker = document.cookie.split(/;\s*/).includes("manabo-review=1"); } catch {}
  if (!marker) return deny();

  let version = 0, timer;
  async function check() {
    const current = ++version;
    clearTimeout(timer);
    if (buyer()) { root.style.visibility = ""; return; }
    try {
      const response = await fetch("/api/reviewer", { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw Error();
      const { expiresAt, now } = await response.json();
      if (current !== version) return;
      const remaining = expiresAt - (now ?? Date.now());
      if (!(remaining > 0)) return deny();
      root.style.visibility = "";
      root.setAttribute("data-review-verified", "");
      root.setAttribute("data-manabo-access", "");
      timer = setTimeout(remaining <= 60000 ? deny : check, Math.min(60000, remaining));
    } catch { if (current === version) deny(); }
  }
  function resume() {
    if (document.hidden) return;
    root.style.visibility = "hidden";
    check();
  }
  window.addEventListener("pageshow", e => { if (e.persisted) resume(); });
  window.addEventListener("focus", resume);
  document.addEventListener("visibilitychange", resume);
  check();
})();
