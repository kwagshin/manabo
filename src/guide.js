import { accessCodeHash, accessKey, gatedPath } from "./access-code.js";

// Return only to a same-site learning page; anything else lands on the directory.
function returnPath() {
  const next = new URLSearchParams(location.search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/kanji/";
  const url = new URL(next, location.origin);
  return url.origin === location.origin && gatedPath.test(url.pathname) ? url.pathname + url.search + url.hash : "/kanji/";
}

function unlocked() {
  try { return localStorage.getItem(accessKey) === accessCodeHash; } catch { return false; }
}

async function sha256(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

const target = returnPath();
if (new URLSearchParams(location.search).has("next") && unlocked()) location.replace(target);

const form = document.querySelector("[data-code-form]");
const input = form.elements.code;
const submit = form.querySelector('button[type="submit"]');
const status = form.querySelector("[data-code-status]");
const messages = {
  empty: "접속코드를 입력해 주세요.",
  invalid: "맞지 않는 접속코드예요. 책에 적힌 코드를 다시 확인해 주세요.",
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
  if (await sha256(code) !== accessCodeHash) return show("invalid");
  try { localStorage.setItem(accessKey, accessCodeHash); } catch {}
  show("success");
  location.assign(target);
});
