import { accessCodeHash, accessKey, gatedPath } from "./access-code.js";

// Return only to a same-site learning page; anything else lands on the directory.
function returnPath() {
  const next = new URLSearchParams(location.search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/kanji/";
  const url = new URL(next, location.origin);
  return url.origin === location.origin && gatedPath.test(url.pathname) ? url.pathname + url.search + url.hash : "/kanji/";
}

const cookie = `${accessKey}=${accessCodeHash}`;

// The same rule as src/access-gate.js: the code kept in localStorage or a cookie, or storage blocked outright.
function admitted() {
  try { if (localStorage.getItem(accessKey) === accessCodeHash) return true; } catch { return true; }
  return document.cookie.split("; ").includes(cookie);
}

// localStorage first; a cookie when it is full. Returns whether learning pages will now let this device in.
function remember() {
  try { localStorage.setItem(accessKey, accessCodeHash); } catch {}
  if (!admitted()) document.cookie = `${cookie}; Max-Age=31536000; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  return admitted();
}

async function sha256(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

const target = returnPath();
if (new URLSearchParams(location.search).has("next") && admitted()) location.replace(target);

const form = document.querySelector("[data-code-form]");
const input = form.elements.code;
const submit = form.querySelector('button[type="submit"]');
const status = form.querySelector("[data-code-status]");
const messages = {
  empty: "접속코드를 입력해 주세요.",
  invalid: "맞지 않는 접속코드예요. 책에 적힌 코드를 다시 확인해 주세요.",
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
  if (await sha256(code) !== accessCodeHash) return show("invalid");
  if (!remember()) return show("unsaved");
  show("success");
  location.assign(target);
});
