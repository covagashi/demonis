import { createHash } from "node:crypto";
import fs from "node:fs";

export function sha1(data: Buffer | Uint8Array | string): string {
  return createHash("sha1").update(data).digest("hex");
}

export function sha256(data: Buffer | Uint8Array | string): string {
  return createHash("sha256").update(data).digest("hex");
}

export function sha1File(path: string): Promise<string> {
  return hashFile(path, "sha1");
}

export function sha256File(path: string): Promise<string> {
  return hashFile(path, "sha256");
}

function hashFile(path: string, algo: "sha1" | "sha256"): Promise<string> {
  return new Promise((resolve, reject) => {
    const h = createHash(algo);
    const s = fs.createReadStream(path);
    s.on("error", reject);
    s.on("data", (chunk) => h.update(chunk));
    s.on("end", () => resolve(h.digest("hex")));
  });
}
