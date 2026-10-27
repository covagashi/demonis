import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { diff } from "../src/diff";
import { sha1OfString, stableStringify } from "../src/manifest";
import { tempDir } from "./support";

describe("release diff", () => {
  it("diff reports bytes to download", async () => {
    const dir = await tempDir("diff");
    const h = (s: string) => sha1OfString(s);
    const from = {
      files: { a: h("a"), b: h("b"), gone: h("gone") },
      version: "v1",
      pipelineVersion: "1.0.0",
    };
    // "changed" cambia b, "new" y "copy" comparten contenido nuevo, "moved" reutiliza un sha1 que ya existía.
    const to = {
      files: {
        a: h("a"),
        b: h("b2"),
        "new": h("n"),
        copy: h("n"),
        moved: h("a"),
      },
      version: "v2",
      pipelineVersion: "1.0.0",
    };
    await writeFile(join(dir, "v1.json"), stableStringify(from));
    await writeFile(join(dir, "v2.json"), stableStringify(to));
    await writeFile(
      join(dir, "v2.sizes.json"),
      stableStringify({ [h("a")]: 100, [h("b2")]: 20, [h("n")]: 5 }),
    );
    const d = await diff({
      from: join(dir, "v1.json"),
      to: join(dir, "v2.json"),
    });
    expect(d.added).toEqual(["copy", "moved", "new"]);
    expect(d.changed).toEqual(["b"]);
    expect(d.removed).toEqual(["gone"]);
    expect(d.objectsToDownload).toBe(2);
    expect(d.bytesToDownload).toBe(25);
  });
});
