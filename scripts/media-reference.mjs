import { createHash } from "node:crypto";
import { driveFileId } from "../src/image-sources.js";

export const sourceFields = ["이미지 1", "이미지 2", "움직이는 획순", "획순 SVG", "획순 이미지"];
export const sourceKey = id => createHash("sha256").update("manabo-drive-file:" + id).digest("hex");

// Persist a stable join key, never the Drive URL or its shareable identifier.
export function protectMediaReferences(rows) {
  return rows.map(row => {
    const result = { ...row };
    for (const field of sourceFields) {
      const value = row[field];
      if (!value || /^media-ref:[0-9a-f]{64}$/.test(value)) continue;
      const id = driveFileId(value);
      if (!id) throw Error(row["한자"] + "의 " + field + " 원본 주소를 확인하세요.");
      result[field] = "media-ref:" + sourceKey(id);
    }
    return result;
  });
}
