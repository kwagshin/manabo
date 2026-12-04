// Installed in the head. Controls work as soon as the initial HTML is visible.
(() => {
  const attempts = new WeakMap();
  const candidates = img => JSON.parse(img.dataset.artCandidates);
  function failed(img) {
    if (!img.isConnected || !img.complete || img.naturalWidth) return;
    const zoom = img.closest("[data-entry-zoom]");
    const figure = zoom.closest("figure");
    const tried = attempts.get(img) || new Set();
    attempts.set(img, tried);
    tried.add(new URL(img.currentSrc || img.src, location.href).pathname);
    const next = candidates(img).find(path => !tried.has(path));
    if (next) {
      img.removeAttribute("srcset");
      zoom.href = next;
      img.src = next;
      return;
    }
    zoom.hidden = true;
    zoom.removeAttribute("href");
    let error = figure.querySelector("[data-art-error]");
    if (!error) {
      error = document.createElement("div");
      error.className = "entry-art-error";
      error.dataset.artError = "";
      error.innerHTML = '<p role="status"></p><button type="button" data-art-retry>다시 시도</button>';
      zoom.after(error);
    }
    // A cached failure may arrive before the parser reaches the style switch; DOMContentLoaded runs this again.
    const toggle = figure.querySelector(".entry-art-switch");
    const isLine = toggle?.getAttribute("aria-checked") === "false";
    error.querySelector("p").textContent = (isLine ? "심플 그림" : "애니 그림") + "을 불러오지 못했어요.";
    if (toggle && !error.querySelector("[data-art-other]")) error.insertAdjacentHTML("beforeend", '<button type="button" data-art-other></button>');
    const other = error.querySelector("[data-art-other]");
    if (other) other.textContent = isLine ? "애니로 보기" : "심플로 보기";
  }
  document.addEventListener("error", event => {
    if (event.target.matches?.("img[data-art-candidates]")) failed(event.target);
  }, true);
  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("img[data-art-candidates]").forEach(failed);
  });
  function select(figure, changeStyle) {
    const zoom = figure.querySelector("[data-entry-zoom]");
    const old = zoom.querySelector("img");
    const toggle = figure.querySelector(".entry-art-switch");
    let urls = candidates(old), srcset = old.getAttribute("srcset");
    if (toggle) {
      const tcg = (toggle.getAttribute("aria-checked") === "true") !== changeStyle;
      const style = tcg ? "tcg" : "ml";
      urls = JSON.parse(toggle.dataset[style]);
      srcset = toggle.dataset[style + "Srcset"];
      toggle.setAttribute("aria-checked", String(tcg));
    }
    // Replacing the element prevents a late error for the previous style taking over.
    const img = new Image(960, 960);
    img.className = old.className;
    img.alt = old.alt;
    img.sizes = old.sizes;
    img.dataset.artCandidates = JSON.stringify(urls);
    zoom.href = urls[0];
    zoom.replaceChildren(img);
    figure.querySelector("[data-art-error]")?.remove();
    zoom.hidden = false;
    if (srcset) img.srcset = srcset;
    img.src = urls[0];
  }

  document.addEventListener("click", event => {
    const control = event.target.closest?.(".entry-art-switch, [data-art-retry], [data-art-other]");
    if (control) {
      const figure = control.closest("figure");
      select(figure, !control.hasAttribute("data-art-retry"));
      if (control.closest("[data-art-error]")) (figure.querySelector(".entry-art-switch") || figure.querySelector("[data-entry-zoom]")).focus();
      return;
    }
    const trigger = event.target.closest?.("[data-entry-zoom]");
    if (!trigger || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const preview = trigger.querySelector("img");
    if (trigger.hidden || !trigger.hasAttribute("href") || (preview.complete && !preview.naturalWidth)) {
      event.preventDefault();
      failed(preview);
      return;
    }
    if (typeof HTMLDialogElement === "undefined" || !HTMLDialogElement.prototype.showModal) return;
    event.preventDefault();
    const viewer = document.createElement("dialog");
    viewer.className = "entry-zoom-dialog";
    viewer.setAttribute("aria-label", trigger.getAttribute("aria-label"));
    const form = document.createElement("form");
    form.method = "dialog";
    const close = document.createElement("button");
    close.type = "submit";
    close.textContent = "닫기";
    form.append(close);
    const art = new Image();
    art.alt = preview.alt;
    const status = document.createElement("p");
    status.setAttribute("role", "status");
    const retry = document.createElement("button");
    retry.type = "button";
    retry.textContent = "다시 시도";
    const open = () => {
      let fallback = preview.naturalWidth ? preview.currentSrc : "";
      art.hidden = true;
      retry.hidden = true;
      status.textContent = "그림을 불러오는 중…";
      art.onload = () => { art.hidden = false; status.textContent = ""; };
      art.onerror = () => {
        if (fallback && art.src !== fallback) { art.src = fallback; fallback = ""; return; }
        status.textContent = "확대 그림을 불러오지 못했어요.";
        retry.hidden = false;
      };
      art.src = trigger.href;
    };
    retry.onclick = open;
    viewer.append(form, art, status, retry);
    document.body.append(viewer);
    viewer.addEventListener("click", event => { if (event.target === viewer) viewer.close(); });
    viewer.addEventListener("close", () => { viewer.remove(); trigger.focus({ preventScroll: true }); }, { once: true });
    viewer.showModal();
    close.focus();
    open();
  });
})();
