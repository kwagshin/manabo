import { createHash } from "node:crypto";

export const testAccessCode = "manabo-browser-fixture";
export const testAccessHash = createHash("sha256").update(testAccessCode).digest("hex");
