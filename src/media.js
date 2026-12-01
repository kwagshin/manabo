import { mediaSourceId, strokeSources } from "./image-sources.js";

export function strokeMediaEntry(row, url, media) {
  for (const source of strokeSources(row)) {
    const entry = media?.items?.stroke?.[mediaSourceId(source)];
    if (entry?.detail?.url === url) return entry;
  }
}

export function mediaCandidates(row, kind = "image1", usage = "card", media) {
  const field = { image1: "이미지 1", image2: "이미지 2" }[kind];
  const sources = kind === "stroke" ? strokeSources(row) : [row[field]];
  const candidates = new Set();
  for (const source of sources) {
    const entry = media?.items?.[kind]?.[mediaSourceId(source)];
    const variants = kind === "stroke" ? [usage] : [usage, usage === "card" ? "detail" : "card"];
    for (const variant of variants) {
      const url = entry?.[variant]?.url;
      if (typeof url === "string" && url.startsWith("/media/" + kind + "/") &&
          /^\/media\/(?:image[12]|stroke)\/[a-f0-9]{64}\.(?:webp|svg)$/.test(url)) candidates.add(url);
    }
  }
  return [...candidates];
}
