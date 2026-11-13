import { describe, expect, it } from "vitest";

import {
  detectDevice,
  isTouchDevice,
  needsRotation,
  parseDeviceSetting,
  resolveDevice,
} from "../src/device";

describe("device", () => {
  it("device: fine pointer is desktop at any size", () => {
    expect(detectDevice({ coarse: false, width: 1280, height: 800 })).toBe(
      "desktop",
    );
    expect(detectDevice({ coarse: false, width: 844, height: 390 })).toBe(
      "desktop",
    );
  });

  it("device: coarse pointer splits tablet and phone by the short side", () => {
    // iPad Air, iPad mini y una tableta Android de 600 de lado corto.
    expect(detectDevice({ coarse: true, width: 1180, height: 820 })).toBe(
      "tablet",
    );
    expect(detectDevice({ coarse: true, width: 1133, height: 744 })).toBe(
      "tablet",
    );
    expect(detectDevice({ coarse: true, width: 960, height: 600 })).toBe(
      "tablet",
    );
    // iPhone 14, iPhone Pro Max, Android pequeño.
    expect(detectDevice({ coarse: true, width: 844, height: 390 })).toBe(
      "phone",
    );
    expect(detectDevice({ coarse: true, width: 932, height: 430 })).toBe(
      "phone",
    );
    expect(detectDevice({ coarse: true, width: 780, height: 360 })).toBe(
      "phone",
    );
  });

  it("device: rotating keeps the mode", () => {
    expect(detectDevice({ coarse: true, width: 390, height: 844 })).toBe(
      "phone",
    );
    expect(detectDevice({ coarse: true, width: 820, height: 1180 })).toBe(
      "tablet",
    );
  });

  it("device: the setting forces the mode", () => {
    expect(resolveDevice("auto", "phone")).toBe("phone");
    expect(resolveDevice(null, "tablet")).toBe("tablet");
    expect(resolveDevice("desktop", "phone")).toBe("desktop");
    expect(resolveDevice("phone", "desktop")).toBe("phone");
    expect(parseDeviceSetting("tablet")).toBe("tablet");
    expect(parseDeviceSetting("watch")).toBeNull();
    expect(parseDeviceSetting(undefined)).toBeNull();
  });

  it("device: touch modes ask to rotate in portrait", () => {
    expect(isTouchDevice("desktop")).toBe(false);
    expect(isTouchDevice("tablet")).toBe(true);
    expect(needsRotation("phone", 390, 844)).toBe(true);
    expect(needsRotation("tablet", 820, 1180)).toBe(true);
    expect(needsRotation("phone", 844, 390)).toBe(false);
    // Una ventana estrecha del PC no pide girar nada.
    expect(needsRotation("desktop", 600, 900)).toBe(false);
  });
});
