import { describe, expect, it } from "vitest";

import { dialogLocalAnswers } from "../../src/panels/dialog/localAnswers";

describe("dialogLocalAnswers", () => {
  it("dialogLocalAnswers reads es.json for 53000 to 53007", () => {
    const texts = dialogLocalAnswers();
    expect(texts[53000]).toBe("Ver Gladiatrool");
    expect(texts[53001]).toBe("Aceptar el Maratón");
    expect(texts[53002]).toBe("Reclamar el Maratón");
    expect(texts[53003]).toBe("Aceptar Los Doce");
    expect(texts[53004]).toBe("Reclamar Los Doce");
    expect(texts[53005]).toBe("Reclamar Karnage");
    expect(texts[53006]).toBe("Aceptar el Sacheur");
    expect(texts[53007]).toBe("Reclamar el Sacheur");
    expect(Object.keys(texts)).toHaveLength(8);
  });
});
