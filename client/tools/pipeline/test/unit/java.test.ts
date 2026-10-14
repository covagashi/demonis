import { describe, expect, it } from "vitest";

import { JAVA_HEAP, javaArgs } from "../../src/config";

describe("java heap limit", () => {
  it("java args include the shared heap limit", () => {
    expect(JAVA_HEAP).toBe("-Xmx1536m");
    const args = javaArgs(["-jar", "ffdec.jar", "--help"]);
    expect(args[0]).toBe(JAVA_HEAP);
    expect(args).toEqual(["-Xmx1536m", "-jar", "ffdec.jar", "--help"]);
  });
});
