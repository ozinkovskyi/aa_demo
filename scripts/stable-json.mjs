import { createHash } from "node:crypto";

function ordered(value) {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, ordered(value[key])])
    );
  }
  return value;
}

export const stableJson = (value) => JSON.stringify(ordered(value));

export const sha256 = (value) =>
  createHash("sha256").update(typeof value === "string" ? value : stableJson(value)).digest("hex");
