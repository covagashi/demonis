import { describe, expect, it } from "vitest";

import {
  createQuestsState,
  type LangData,
  selectFrigostSearchVisible,
  selectQuestJournal,
} from "../../src";

const LANG = {
  maps: {
    MA: {
      m: { "20605": { sa: 800 }, "7411": { sa: 11 } },
      sa: { "800": { a: 48 }, "11": { a: 1 } },
    },
  },
  quests: {
    Q: {
      q: { "613": "La maire de glace" },
      s: { "1201": { n: "null", d: "", r: [] } },
      o: {},
    },
  },
} as unknown as LangData;

describe("selectFrigostSearchVisible", () => {
  it("is visible on Frigost maps", () => {
    const quests = createQuestsState();
    expect(selectFrigostSearchVisible(20605, quests, LANG)).toBe(true);
    expect(selectFrigostSearchVisible(7411, quests, LANG)).toBe(false);
    expect(selectFrigostSearchVisible(null, quests, LANG)).toBe(false);
  });

  it("is visible with a running Frigost quest, not a finished one", () => {
    const base = createQuestsState();
    const running = { ...base, list: [{ id: 613, done: false }] };
    const done = { ...base, list: [{ id: 613, done: true }] };
    const other = { ...base, list: [{ id: 181, done: false }] };
    expect(selectFrigostSearchVisible(7411, running, LANG)).toBe(true);
    expect(selectFrigostSearchVisible(7411, done, LANG)).toBe(false);
    expect(selectFrigostSearchVisible(7411, other, LANG)).toBe(false);
  });
});

describe("selectQuestJournal list items", () => {
  it("carries the step name and progress once the QS arrived", () => {
    const quests = {
      ...createQuestsState(),
      list: [
        { id: 613, done: false },
        { id: 556, done: false },
      ],
      details: new Map([
        [
          613,
          {
            id: 613,
            currentStep: 1201,
            objectives: [
              { id: 1, done: true },
              { id: 2, done: false },
            ],
            previousStep: null,
            nextStep: null,
            dialogId: null,
            dialogParams: "",
          },
        ],
      ]),
    };
    const items = selectQuestJournal(quests, LANG).items;
    const frigost = items.find((i) => i.id === 613);
    expect(frigost?.progress).toEqual({ done: 1, total: 2 });
    // La etapa sin nombre (`"null"` en el lang) no se muestra.
    expect(frigost?.stepName).toBeNull();
    expect(items.find((i) => i.id === 556)?.progress).toBeNull();
  });
});
