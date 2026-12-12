// Static navigation guard, inlined before paint. Match the storage fallback in access-code.js.
// This guards the UI; restricting delivery of the assets themselves requires server authorization.
(() => {
  function checkAdmission() {
    try { if (localStorage.getItem("__ACCESS_KEY__") === "__ACCESS_HASH__") return; } catch {}
    try { if (document.cookie.split(/;\s*/).includes("__ACCESS_KEY__=__ACCESS_HASH__")) return; } catch {}
    document.documentElement.style.display = "none";
    location.replace("/?next=" + encodeURIComponent(location.pathname + location.search + location.hash));
  }
  checkAdmission();
  window.addEventListener("pageshow", event => {
    if (event.persisted) checkAdmission();
  });
})();
