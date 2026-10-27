import { describe, expect, it } from "vitest";

import { checkI18n, scanSource } from "../../scripts/check-i18n";

const es = {
  "a.hello": "Hola",
  "a.items_one": "{count} cosa",
  "a.items_other": "{count} cosas",
  "b.x.one": "Uno",
};

function run(
  text: string,
  extra: Partial<Parameters<typeof checkI18n>[0]> = {},
) {
  return checkI18n({
    es,
    fr: { "a.hello": "Salut" },
    sources: [{ file: "Fake.tsx", text, jsx: true }],
    ...extra,
  });
}

describe("check-i18n", () => {
  it("check-i18n: flags literal JSX text", () => {
    const report = run(`export const A = () => <p>Hola mundo</p>;`);
    expect(report.literals).toEqual([
      { file: "Fake.tsx", line: 1, text: "Hola mundo" },
    ]);
    expect(report.literalFiles).toBe(1);
  });

  it("check-i18n: accepts t(), numbers, signs and i18n-ignore", () => {
    const report = run(
      [
        `export const A = () => (`,
        `  <div>`,
        `    <p>{t("a.hello")}</p>`,
        `    <p>12 / 40 · +3 %</p>`,
        `    <p>{t("a.items", { count: 2 })} {t("b.x.one")}</p>`,
        `    <span>{/* i18n-ignore */}OK</span>`,
        `    <span>{"Texto suelto"}</span>`,
        `  </div>`,
        `);`,
      ].join("\n"),
    );
    expect(report.literals.map((l) => l.text)).toEqual(["Texto suelto"]);
    expect(report.ignored).toBe(1);
    expect(report.missing).toEqual([]);
    expect(report.unused).toEqual([]);
  });

  it("check-i18n: flags letters with accents and enye", () => {
    const report = run(`export const A = () => <p>año</p>;`);
    expect(report.literals).toHaveLength(1);
  });

  it("check-i18n: reports missing, unused and extra fr keys", () => {
    const report = checkI18n({
      es,
      fr: { "a.hello": "Salut", "z.extra": "?" },
      sources: [
        { file: "F.ts", text: `t("a.hello"); t("a.nope");`, jsx: false },
      ],
    });
    expect(report.missing.map((m) => m.key)).toEqual(["a.nope"]);
    expect(report.unused).toEqual(["a.items_one", "a.items_other", "b.x.one"]);
    expect(report.frExtra).toEqual(["z.extra"]);
  });

  it("check-i18n: template prefixes mark keys as used", () => {
    const scan = scanSource("F.ts", "t(`b.x.${id}`); // i18n-dynamic: q.");
    expect([...scan.dynamicPrefixes].sort()).toEqual(["b.x.", "q."]);
  });
});
