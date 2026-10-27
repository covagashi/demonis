import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  formatDate,
  formatNumber,
  getLanguage,
  setLanguage,
  t,
  useLanguage,
} from "../../src";
import es from "../../src/i18n/es.json";
import fr from "../../src/i18n/fr.json";

// Las pruebas añaden claves propias al diccionario compartido (el módulo JSON es el mismo objeto).
const esDict = es as Record<string, string>;
const frDict = fr as Record<string, string>;
esDict["test.items_one"] = "{count} objeto";
esDict["test.items_other"] = "{count} objetos";
esDict["test.onlyEs"] = "Solo en español";
frDict["test.items_one"] = "{count} objet";
frDict["test.items_other"] = "{count} objets";

afterEach(() => setLanguage("es"));

describe("t", () => {
  it("t: plural one and other in es", () => {
    expect(t("test.items", { count: 1 })).toBe("1 objeto");
    expect(t("test.items", { count: 0 })).toBe("0 objetos");
    expect(t("test.items", { count: 5 })).toBe("5 objetos");
    setLanguage("fr");
    expect(t("test.items", { count: 0 })).toBe("0 objet");
    expect(t("test.items", { count: 2 })).toBe("2 objets");
  });

  it("t: falls back to es when fr misses", () => {
    setLanguage("fr");
    expect(t("test.onlyEs")).toBe("Solo en español");
    expect(t("login.title")).toBe("Connexion");
  });

  it("t: falls back to the key itself and warns once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(t("test.missing.key")).toBe("test.missing.key");
    expect(t("test.missing.key")).toBe("test.missing.key");
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("t: useLanguage repaints on setLanguage", () => {
    function Probe() {
      useLanguage();
      return <p>{t("login.title")}</p>;
    }
    const { container } = render(<Probe />);
    expect(container.textContent).toBe("Conexión");
    act(() => setLanguage("fr"));
    expect(getLanguage()).toBe("fr");
    expect(container.textContent).toBe("Connexion");
  });
});

describe("format", () => {
  it("formatNumber: thin space thousands", () => {
    expect(formatNumber(1176)).toBe("1 176");
    expect(formatNumber(1234567)).toBe("1 234 567");
  });

  it("formatDate: follows the language", () => {
    const day = new Date(Date.UTC(2026, 9, 27, 12));
    const opts = { dateStyle: "long", timeZone: "UTC" } as const;
    expect(formatDate(day, opts, "es")).toBe("27 de octubre de 2026");
    expect(formatDate(day, opts, "fr")).toBe("27 octobre 2026");
  });
});
