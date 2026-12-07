import { accessCodeHash, accessKey } from "./access-code.js";

function hasEntryRecord() {
  try {
    if (localStorage.getItem(accessKey) === accessCodeHash) return true;
  } catch {
    // Cookies can still hold a record when localStorage is blocked.
  }
  try {
    return document.cookie.split("; ").includes(`${accessKey}=${accessCodeHash}`);
  } catch {
    return false;
  }
}

// Keep old links to a specific kanji or filtered view on their original route.
const params = new URLSearchParams(location.search);
if (location.hash.startsWith("#kanji=") || params.has("grade") || params.has("jlpt")) {
  location.replace(`/kanji/${location.search}${location.hash}`);
} else {
  location.replace(hasEntryRecord() ? "/kanji/" : "/guide/");
}
