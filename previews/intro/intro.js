// Local preview only. The browser stands in for the planned Worker: a fixed mock code
// table replaces D1, and localStorage replaces the signed device cookie.
const mockCodes = new Map([["TEST-2324", "active"]]);
const deviceKey = "manabo-preview-mock-device-v1";
const buyerPaths = /^\/(?:kanji|reading|learn)\//;

// Same rule as the design doc: only same-site buyer paths, never //host or /\host.
function returnPath(search) {
  const next = new URLSearchParams(search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/kanji/";
  const url = new URL(next, location.origin);
  return url.origin === location.origin && buyerPaths.test(url.pathname) ? url.pathname + url.search : "/kanji/";
}

function registeredDevice() {
  try {
    const device = JSON.parse(localStorage.getItem(deviceKey));
    return mockCodes.get(device?.code) === "active";
  } catch { return false; }
}

const target = returnPath(location.search);
if (new URLSearchParams(location.search).has("next") && registeredDevice()) location.replace(target);

const form = document.querySelector("[data-code-form]");
const input = form.elements.code;
const submit = form.querySelector('button[type="submit"]');
const status = form.querySelector("[data-code-status]");

const messages = {
  empty: "접속코드를 입력해 주세요.",
  invalid: "맞지 않는 접속코드예요. 다시 확인하고 입력해 주세요.",
  checking: "확인하고 있어요…",
  success: "이 기기를 등록했어요. 이동합니다.",
};

function show(state) {
  form.dataset.state = state;
  status.textContent = messages[state] ?? "";
  const error = state === "empty" || state === "invalid";
  input.setAttribute("aria-invalid", String(error));
  submit.disabled = state === "checking" || state === "success";
  input.readOnly = state === "checking" || state === "success";
  if (error) { input.focus(); input.select(); }
}

input.addEventListener("input", () => { if (form.dataset.state !== "checking") show("idle"); });

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (form.dataset.state === "checking") return;
  const code = input.value.trim().toUpperCase();
  if (!code) return show("empty");
  show("checking");
  await new Promise(resolve => setTimeout(resolve, 300));
  if (mockCodes.get(code) !== "active") return show("invalid");
  localStorage.setItem(deviceKey, JSON.stringify({ code, registeredAt: Date.now() }));
  show("success");
  location.assign(target);
});

document.querySelector("[data-mock-reset]").addEventListener("click", () => {
  localStorage.removeItem(deviceKey);
  input.value = "";
  show("idle");
});
