import { accessCodeHash, accessCookie, accessKey, gatedPath, hasAccess } from "./access-code.js";
import { setupBookPreview } from "./guide-book-preview.js";

// Return only to a same-site learning page; anything else lands on the directory.
function returnPath(next) {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/kanji/";
  const url = new URL(next, location.origin);
  return url.origin === location.origin && gatedPath.test(url.pathname) ? url.pathname + url.search + url.hash : "/kanji/";
}

// localStorage first; a cookie when it is full. Returns whether learning pages will now let this device in.
function remember() {
  try { localStorage.setItem(accessKey, accessCodeHash); } catch {}
  if (hasAccess()) return true;
  try {
    document.cookie = `${accessCookie}; Max-Age=31536000; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  } catch { return false; }
  return hasAccess();
}

async function sha256(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

const hasAdmissionRecord = hasAccess();
function hasReviewMarker() {
  try { return document.cookie.split(/;\s*/).includes("manabo-review=1"); }
  catch { return false; }
}

function homeRedirect(params, target) {
  if (params.has("next")) return hasAdmissionRecord ? target : "";
  if (params.get("guide") === "1") {
    params.delete("guide");
    const search = params.size ? "?" + params.toString() : "";
    return "/guide/" + search + location.hash;
  }
  // Old home links to a kanji or filtered view still go through the catalog.
  if (location.hash.startsWith("#kanji=") || params.has("grade") || params.has("jlpt")) {
    return `/kanji/${location.search}${location.hash}`;
  }
  return hasAdmissionRecord ? "/kanji/" : "";
}

if (hasAdmissionRecord) {
  for (const link of document.querySelectorAll("[data-guide-link]")) {
    link.href = link.dataset.guideLink;
  }
}

const artSwitch = document.querySelector("[data-guide-art-switch]");
artSwitch.addEventListener("click", () => {
  const showAnimation = artSwitch.getAttribute("aria-checked") !== "true";
  artSwitch.setAttribute("aria-checked", String(showAnimation));
});

function setupEntryForm(form) {
  const params = new URLSearchParams(location.search);
  const target = returnPath(params.get("next"));
  const destination = homeRedirect(params, target);
  if (destination) {
    document.documentElement.style.display = "none";
    location.replace(destination);
    return;
  }

  // The marker is only a hint. Protected pages always verify the HttpOnly session.
  if (hasReviewMarker()) {
    fetch("/api/reviewer", { cache: "no-store" }).then(async response => {
      if (response.ok && (await response.json()).expiresAt) location.replace(target);
      else document.cookie = "manabo-review=; Max-Age=0; Path=/";
    }).catch(() => {});
  }
  const input = form.querySelector("#access-code");
  const submit = form.querySelector('button[type="submit"]');
  const status = form.querySelector("[data-code-status]");
  const messages = {
    empty: "접속 코드를 입력해 주세요.",
    offline: "리뷰 권한을 확인하지 못했어요. 다시 시도해 주세요.",
    invalid: "맞지 않는 접속 코드예요. 책에 적힌 코드를 다시 확인해 주세요.",
    unsaved: "코드는 맞지만 이 브라우저에 입장 기록을 저장하지 못했어요. 브라우저 저장 공간을 비우거나 쿠키 차단을 풀고 다시 입장해 주세요.",
    success: "확인했어요. 이동합니다.",
  };

  function show(state) {
    form.dataset.state = state;
    status.textContent = messages[state] ?? "";
    const error = state === "empty" || state === "invalid";
    input.setAttribute("aria-invalid", String(error));
    submit.disabled = state === "success";
    if (error) { input.focus(); input.select(); }
  }

  input.addEventListener("input", () => show("idle"));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const code = input.value.trim().toLowerCase();
    if (!code) return show("empty");
    if (/^review-[a-z0-9]{4}$/.test(code)) {
      try {
        const response = await fetch("/api/reviewer", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }), signal: AbortSignal.timeout(10000)
        });
        if (!response.ok) return show(response.status === 403 ? "invalid" : "offline");
        const { expiresAt } = await response.json();
        if (!Number.isFinite(expiresAt)) return show("invalid");
        document.cookie = "manabo-review=1; Path=/; SameSite=Lax; Expires=" + new Date(expiresAt).toUTCString();
        if (!document.cookie.split(/;\s*/).includes("manabo-review=1")) return show("unsaved");
        show("success");
        return location.assign(target);
      } catch { return show("offline"); }
    }
    if (await sha256(code) !== accessCodeHash) return show("invalid");
    if (!remember()) return show("unsaved");
    show("success");
    location.assign(target);
  });
}

const form = document.querySelector("[data-code-form]");
if (form) setupEntryForm(form);

function setupPurchaseCountdown(countdown) {
  const dayLength = 24 * 60 * 60 * 1000;
  const koreaTimeOffset = 9 * 60 * 60 * 1000;
  const deadline = Date.parse(countdown.dataset.purchaseDeadline);
  let timer;

  function update() {
    clearTimeout(timer);
    const now = Date.now() + koreaTimeOffset;
    const today = Math.floor(now / dayLength) * dayLength;
    const daysLeft = (deadline - today) / dayLength;

    countdown.hidden = daysLeft < 0;
    if (countdown.hidden) return;
    countdown.textContent = daysLeft === 0 ? "D-Day" : `D-${daysLeft}일`;
    timer = setTimeout(update, today + dayLength - now);
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) update();
  });
  window.addEventListener("pageshow", update);
  update();
}

const purchaseCountdown = document.querySelector("[data-purchase-deadline]");
if (purchaseCountdown) setupPurchaseCountdown(purchaseCountdown);

setupBookPreview(document.querySelector("[data-book-preview]"));

const webGuide = document.querySelector("#web-guide");
const guideVideoButtons = webGuide.querySelectorAll("[data-guide-video]");
const guideVideo = webGuide.querySelector("#guide-web-video iframe");
for (const button of guideVideoButtons) {
  button.addEventListener("click", () => {
    if (button.getAttribute("aria-pressed") === "true") return;

    for (const choice of guideVideoButtons) {
      choice.setAttribute("aria-pressed", String(choice === button));
    }
    const name = button.querySelector(".guide-web-feature-name").textContent.trim();
    const title = name + " 안내 영상";
    guideVideo.title = title;
    guideVideo.src = "https://www.youtube-nocookie.com/embed/" + button.dataset.guideVideo;
  });
}

const topLink = document.querySelector("#guide-top");
const guideHeadings = document.querySelectorAll(".guide-heading");
const motionAllowed = window.matchMedia("(prefers-reduced-motion: no-preference)");

function updateGuideScroll(event) {
  topLink.classList.toggle("visible", window.scrollY > 300);
  if (!motionAllowed.matches) return;

  const viewportBottom = window.innerHeight;
  const revealTop = viewportBottom * 0.2;
  const revealBottom = viewportBottom * 0.8;
  const resetTop = event ? 0 : revealTop;
  const resetBottom = event ? viewportBottom : revealBottom;

  for (const heading of guideHeadings) {
    const { top, bottom } = heading.getBoundingClientRect();
    if (top <= revealBottom && bottom >= revealTop) heading.toggleAttribute("data-reveal-pending", false);
    else if (bottom <= resetTop || top >= resetBottom) heading.toggleAttribute("data-reveal-pending", true);
  }
}

window.addEventListener("scroll", updateGuideScroll, { passive: true });
window.addEventListener("resize", updateGuideScroll);
updateGuideScroll();
