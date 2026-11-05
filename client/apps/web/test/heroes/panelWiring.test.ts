// @vitest-environment jsdom
/**
 * Sprint 19, panel montado: filas guardadas recreadas en su hueco (`restoreRows`) y credenciales
 * del diálogo de cuenta (`heroSecrets`).
 */
import { createHeroesManager, systemClock } from "@dc/game-core";
import { describe, expect, it, vi } from "vitest";

import {
  createHeroSecrets,
  type SecretsBridge,
} from "../../src/renderer/heroes/heroSecrets";
import { restoreRows } from "../../src/renderer/heroes/restoreRows";

function manager() {
  const m = createHeroesManager({
    limit: 8,
    clock: systemClock,
    opener: () => Promise.resolve(),
    closer: () => Promise.resolve(),
  });
  m.attachPrimary();
  return m;
}

describe("restoreRows", () => {
  it("restoreRows: saved slots come back disconnected in their own slot", () => {
    const m = manager();
    const slots = [
      { profileKey: "primary-1", label: "Dcuno" },
      { profileKey: "secondary-4", label: "Cuatro" },
      { profileKey: "secondary-2", label: "Dos" },
    ];
    expect(restoreRows(m, slots)).toEqual([]); // modo apagado
    m.enable();
    expect(restoreRows(m, slots)).toEqual(["h2", "h4"]);
    const rows = m
      .snapshot()
      .sessions.map((r) => [r.id, r.profileKey, r.label, r.status]);
    expect(rows).toEqual([
      ["h1", "primary-1", "Sesión principal", "connecting"],
      ["h2", "secondary-2", "Dos", "disconnected"],
      ["h4", "secondary-4", "Cuatro", "disconnected"],
    ]);
    // Ya están: no se duplican.
    expect(restoreRows(m, slots)).toEqual([]);
    // Un perfil sin hueco guardado usa la etiqueta de respaldo.
    expect(restoreRows(m, slots, ["secondary-3"], () => "Tres")).toEqual([
      "h3",
    ]);
    expect(m.snapshot().sessions.find((r) => r.id === "h3")?.label).toBe(
      "Tres",
    );
  });
});

function bridge(available = true) {
  const disk = new Map<string, string>();
  const api: SecretsBridge = {
    get: vi.fn(async (k: string) => disk.get(k)),
    set: vi.fn(async (k: string, v: string) => {
      if (!available) throw new Error("unavailable");
      disk.set(k, v);
    }),
    delete: vi.fn(async (k: string) => {
      disk.delete(k);
    }),
  };
  return { api, disk };
}

describe("heroSecrets", () => {
  it("heroSecrets: remember stores encrypted, otherwise one connection in memory", async () => {
    const { api, disk } = bridge();
    const s = createHeroSecrets(api);
    await s.save({
      profileKey: "secondary-2",
      account: "dctest2",
      password: "pw",
      remember: true,
    });
    expect(JSON.parse(disk.get("secondary-2") ?? "")).toEqual({
      v: 1,
      account: "dctest2",
      password: "pw",
    });
    expect(await s.stored("secondary-2")).toEqual({
      account: "dctest2",
      remembered: true,
    });

    // Editar con la contraseña vacía conserva la guardada y pone al día la cuenta.
    await s.save({
      profileKey: "secondary-2",
      account: "otra",
      password: null,
      remember: true,
    });
    expect(JSON.parse(disk.get("secondary-2") ?? "")).toEqual({
      v: 1,
      account: "otra",
      password: "pw",
    });

    // Sin recordar: fuera del disco y solo para la próxima conexión.
    await s.save({
      profileKey: "secondary-3",
      account: "dctest3",
      password: "x",
      remember: false,
    });
    expect(disk.has("secondary-3")).toBe(false);
    expect(await s.stored("secondary-3")).toEqual({
      account: "dctest3",
      remembered: false,
    });
    expect(await s.source.get("secondary-3")).toContain('"password":"x"');
    expect(await s.source.get("secondary-3")).toBeUndefined();

    await s.forget("secondary-2");
    expect(disk.has("secondary-2")).toBe(false);
  });

  it("heroSecrets: unavailable keeps password in memory only", async () => {
    const { api, disk } = bridge(false);
    const s = createHeroSecrets(api);
    const result = await s.save({
      profileKey: "secondary-2",
      account: "a",
      password: "p",
      remember: true,
    });
    expect(result).toEqual({ remembered: false, unavailable: true });
    expect(disk.size).toBe(0);
    expect(await s.source.get("secondary-2")).toContain('"account":"a"');
  });
});
