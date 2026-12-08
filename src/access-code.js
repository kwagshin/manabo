// The access code printed in the PDF book, stored only as SHA-256 of its trimmed lower-case form.
// To change the code: node -e 'console.log(require("crypto").createHash("sha256").update("새코드").digest("hex"))'
// Changing it asks every device to enter the new code again.
export const accessCodeHash = "04342a15b6372b8f6ff699dbbbcad04f17f25261a782927ca5dd7f32b9f2dda2";
export const accessKey = "manabo-access-v1";
// Learning pages that ask for the code. Everything else (home, guide, policies) stays open.
export const gatedPath = /^\/(?:kanji|learn|reading)(?:\/|$)/;

export const accessCookie = `${accessKey}=${accessCodeHash}`;

export function hasAccess({ allowBlockedStorage = true } = {}) {
  try {
    if (localStorage.getItem(accessKey) === accessCodeHash) return true;
  } catch {
    if (allowBlockedStorage) return true;
  }
  try {
    return document.cookie.split("; ").includes(accessCookie);
  } catch {
    return false;
  }
}
