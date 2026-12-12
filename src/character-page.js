import "./study-lookup.js";
import { setupEntryNavigation } from "./study-path.js";

function updateStroke(picture) {
  const dark = document.documentElement.dataset.theme === "dark";
  const variant = dark ? "dark" : "light";
  const url = picture.dataset.entryStroke;
  picture.querySelector("source").srcset = url + "?view=" + variant + "-still#" + variant + "-still";
  picture.querySelector("img").src = url + (dark ? "?view=dark#dark" : "#light");
}
function updateStrokeImages() {
  document.querySelectorAll("picture[data-entry-stroke]:not([data-fallback])").forEach(updateStroke);
}
for (const img of document.querySelectorAll("img[data-media-fallbacks]")) {
  const fallbacks = JSON.parse(img.dataset.mediaFallbacks);
  const original = img.getAttribute("src");
  const picture = img.closest("picture[data-entry-stroke]");
  const media = picture || img;
  let index = 0;
  function useFallback() {
    if (!img.complete || img.naturalWidth) return;
    if (picture) {
      picture.dataset.fallback = "";
      picture.querySelector("source").removeAttribute("srcset");
      img.classList.add("entry-static-stroke");
    }
    if (index < fallbacks.length) {
      img.removeAttribute("srcset");
      img.src = fallbacks[index++];
    } else if (img.matches(".entry-stroke") && !media.hidden) {
      media.hidden = true;
      media.after(strokeRecovery());
    }
  }
  function strokeRecovery() {
    const recovery = document.createElement("div");
    recovery.className = "entry-art-error";
    recovery.dataset.strokeError = "";
    recovery.innerHTML = '<p role="status">획순을 불러오지 못했어요.</p><button type="button">다시 시도</button>';
    recovery.querySelector("button").addEventListener("click", () => {
      index = 0;
      media.hidden = false;
      recovery.remove();
      if (picture) {
        delete picture.dataset.fallback;
        img.classList.remove("entry-static-stroke");
        updateStroke(picture);
      } else img.src = original;
    });
    return recovery;
  }
  img.addEventListener("error", useFallback);
  useFallback();
}
updateStrokeImages();
new MutationObserver(updateStrokeImages).observe(document.documentElement, {
  attributes: true, attributeFilter: ["data-theme"],
});

const entry = document.querySelector("[data-entry-kanji]");
const mapButton = entry?.querySelector("[data-sample-map]");
if (mapButton) {
  const dialog = entry.querySelector(".entry-map-dialog");
  const frame = dialog.querySelector("iframe");
  mapButton.addEventListener("click", () => {
    dialog.showModal();
    frame.src = frame.dataset.src;
  });
  dialog.addEventListener("close", () => frame.removeAttribute("src"));
  frame.addEventListener("load", () => {
    const doc = frame.contentDocument;
    doc?.addEventListener("keydown", event => {
      if (event.key === "Escape" && !doc.querySelector("dialog[open]")) {
        event.preventDefault();
        dialog.close();
      }
    }, true);
  });
} else if (entry) setupEntryNavigation(entry);

for (const toggle of document.querySelectorAll(".entry-art-switch")) {
  const figure = toggle.closest("figure");
  const img = figure.querySelector(".entry-art");

  function fitLineArt(img) {
    if (toggle.getAttribute("aria-checked") === "true" || !img.naturalWidth) return;
    // Keep every part of the drawing visible while using its white margin to
    // enlarge it. Some drawings have much less margin than others.
    try {
      const size = 256;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      context.fillStyle = "white";
      context.fillRect(0, 0, size, size);
      context.drawImage(img, 0, 0, size, size);
      const pixels = context.getImageData(0, 0, size, size).data;
      let radius = 0;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        if (pixels[i] < 245 || pixels[i + 1] < 245 || pixels[i + 2] < 245) {
          radius = Math.max(radius, Math.abs(x + .5 - size / 2), Math.abs(y + .5 - size / 2));
        }
      }
      const scale = radius ? Math.max(1, Math.min(1.3, (size / 2 - 2) / radius)) : 1;
      img.style.setProperty("--entry-line-scale", String(scale));
    } catch {
      // Keep the complete drawing visible if pixel sampling is unavailable.
      img.style.setProperty("--entry-line-scale", "1");
    }
  }
  figure.addEventListener("load", event => {
    if (event.target.matches(".entry-art")) fitLineArt(event.target);
  }, true);
  if (img.complete) fitLineArt(img);
}
