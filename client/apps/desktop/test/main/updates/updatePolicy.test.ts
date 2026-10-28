import { describe, expect, it } from "vitest";

import {
  type UpdatePolicyInput,
  updatePolicy,
} from "../../../src/main/updates/updatePolicy";

const base: UpdatePolicyInput = {
  platform: "linux",
  packageType: undefined,
  signed: false,
  appImagePath: undefined,
  appImageWritable: false,
  isPackaged: true,
};

describe("updatePolicy", () => {
  it("updatePolicy table", () => {
    const rows: Array<[string, Partial<UpdatePolicyInput>, string]> = [
      ["sin empaquetar", { isPackaged: false, platform: "win32" }, "disabled"],
      [
        "sin empaquetar en macOS firmado",
        { isPackaged: false, platform: "darwin", signed: true },
        "disabled",
      ],
      ["Windows NSIS", { platform: "win32", packageType: "nsis" }, "auto"],
      [
        "Linux AppImage escribible",
        {
          appImagePath: "/home/u/Demonis.AppImage",
          appImageWritable: true,
          packageType: "appimage",
        },
        "auto",
      ],
      [
        "Linux AppImage sin permiso de escritura",
        { appImagePath: "/opt/Demonis.AppImage", appImageWritable: false },
        "notify",
      ],
      ["Linux deb", { packageType: "deb" }, "notify"],
      [
        "Linux deb aunque haya APPIMAGE",
        {
          packageType: "deb",
          appImagePath: "/x.AppImage",
          appImageWritable: true,
        },
        "notify",
      ],
      [
        "Linux linux-unpacked sin APPIMAGE",
        { appImageWritable: true },
        "notify",
      ],
      [
        "macOS firmado",
        { platform: "darwin", signed: true, packageType: "mac" },
        "auto",
      ],
      [
        "macOS sin firma",
        { platform: "darwin", signed: false, packageType: "mac" },
        "notify",
      ],
      ["plataforma desconocida", { platform: "freebsd" }, "disabled"],
    ];
    for (const [name, patch, expected] of rows) {
      expect(updatePolicy({ ...base, ...patch }), name).toBe(expected);
    }
  });
});
