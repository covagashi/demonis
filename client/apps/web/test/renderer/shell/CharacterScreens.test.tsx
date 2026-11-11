// @vitest-environment jsdom
import type { AccountState } from "@dc/game-core";
import { DEFAULT_PARSE_CONTEXT, parseServer } from "@dc/protocol";
import {
  act,
  cleanup,
  fireEvent,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { fakeSource, renderShell, stateWith } from "./harness";

afterEach(cleanup);

/** `ALK` real de tres personajes: uno de nivel 87, uno muerto y uno de nivel 12. */
const ALK =
  "ALK86400000|3|38;Dcuno;87;80;5a3a22;-1;2f6db0;,,,,;0;2;0|39;Dckaput;134;50;-1;-1;8a2a2a;,,,,;1;2;1|40;Dctres;12;31437;-1;-1;-1;,,,,;0;2;0";

function characters(line = ALK): AccountState["characters"] {
  const packet = parseServer(line, DEFAULT_PARSE_CONTEXT);
  if (packet.kind !== "char.list") throw new Error(packet.kind);
  return packet.characters;
}

const charPick = (extra: Parameters<typeof stateWith>[1] = {}) =>
  stateWith("charPick", {
    selectedServerId: 2,
    characters: characters(),
    secretQuestion: "¿Cómo se llamaba tu primer bouftou?",
    ...extra,
  });

const play = () => screen.getByRole("button", { name: "Jugar" });

describe("CharacterSelectScreen", () => {
  it("CharacterSelectScreen: play disabled for dead character", async () => {
    const source = fakeSource(charPick());
    await renderShell(source);
    expect(screen.getByText("3 / 5 personajes")).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: "Crear personaje" }),
    ).toHaveLength(2);
    expect(play().getAttribute("aria-disabled")).toBeNull();
    const dead = screen.getByRole("radio", { name: /Dckaput.*muerto/ });
    expect(screen.getByText("Muerto")).toBeTruthy();
    expect(screen.getByText("Mercante")).toBeTruthy();
    fireEvent.click(dead);
    expect(play().getAttribute("aria-disabled")).toBe("true");
    fireEvent.doubleClick(dead);
    fireEvent.click(play());
    expect(source.intents).toEqual([]);
  });

  it("CharacterSelectScreen: double click plays", async () => {
    const source = fakeSource(charPick());
    await renderShell(source);
    fireEvent.doubleClick(screen.getByRole("radio", { name: /Dctres/ }));
    expect(source.intents).toEqual([
      { type: "selectCharacter", characterId: 40 },
    ]);
    // La clase moderna sale de su gfx (Zobal, ModernClassVisualRegistry.java).
    expect(
      screen.getByRole("radio", { name: /Dctres, Zobal de nivel 12/ }),
    ).toBeTruthy();
  });

  it("CharacterSelectScreen: empty, loading and ASE error", async () => {
    const source = fakeSource(stateWith("charPick", { characters: null }));
    await renderShell(source);
    expect(screen.getByText("Cargando personajes…")).toBeTruthy();
    await act(async () =>
      source.set(
        stateWith("charPick", { characters: characters("ALK86400000|0") }),
      ),
    );
    expect(
      screen.getAllByRole("button", { name: "Crear personaje" }),
    ).toHaveLength(5);
    await act(async () =>
      source.set(
        stateWith("charPick", {
          characters: characters("ALK86400000|0"),
          lastSelectError: true,
        }),
      ),
    );
    expect(screen.getByRole("alert").textContent).toBe(
      "Ese personaje no pertenece a la cuenta.",
    );
  });
});

describe("CharacterSelectScreen: regalos (sprint 53, E8)", () => {
  const gifts = {
    title: "",
    text: "",
    items: [
      { templateId: 311, quantity: 5 },
      { templateId: 1, quantity: 1 },
    ],
  };

  it("lists the gifts in a dialog of their own, gives them and can reopen it", async () => {
    const source = fakeSource(charPick({ gifts }));
    await renderShell(source);
    const dialog = screen.getByRole("dialog", { name: "Regalos de la cuenta" });
    const give = within(dialog).getAllByRole("button", { name: "Dar a Dcuno" });
    expect(give).toHaveLength(2);
    expect(within(dialog).getByText(/×5/u)).toBeTruthy();
    fireEvent.click(give[0] as HTMLElement);
    expect(source.intents).toEqual([
      { type: "attributeGift", templateId: 311, characterId: 38 },
    ]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Cerrar" }));
    expect(
      screen.queryByRole("dialog", { name: "Regalos de la cuenta" }),
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Regalos" }));
    expect(
      screen.getByRole("dialog", { name: "Regalos de la cuenta" }),
    ).toBeTruthy();
  });
});

describe("DeleteDialog", () => {
  it("DeleteDialog: asks secret answer from level 20", async () => {
    const source = fakeSource(charPick());
    await renderShell(source);
    // Nivel 12: sin pregunta secreta.
    fireEvent.click(screen.getByRole("radio", { name: /Dctres/ }));
    fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
    expect(screen.queryByLabelText("Respuesta secreta")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    // Nivel 87: la pregunta de AQ y el campo; «Borrar» espera la respuesta.
    fireEvent.click(screen.getByRole("radio", { name: /Dcuno/ }));
    fireEvent.click(screen.getByRole("button", { name: "Borrar" }));
    expect(
      screen.getByText("¿Cómo se llamaba tu primer bouftou?"),
    ).toBeTruthy();
    const confirm = screen
      .getAllByRole("button", { name: "Borrar" })
      .at(-1) as HTMLElement;
    expect(confirm.getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(screen.getByLabelText("Respuesta secreta"), {
      target: { value: "Bouftou rey" },
    });
    fireEvent.click(confirm);
    expect(source.intents).toEqual([
      { type: "deleteCharacter", characterId: 38, secretAnswer: "Bouftou rey" },
    ]);
    // `ADE`: banda de respuesta incorrecta.
    await act(async () => source.set(charPick({ lastDeleteError: true })));
    expect(
      screen.getByText(
        "Respuesta incorrecta. El personaje sigue en tu cuenta.",
      ),
    ).toBeTruthy();
  });
});

describe("CharacterCreateScreen", () => {
  const open = async (state = charPick()) => {
    const source = fakeSource(state);
    await renderShell(source);
    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Crear personaje",
      })[0] as HTMLElement,
    );
    return source;
  };
  // Por el texto: en `loading` el indicador cambia el nombre accesible del botón.
  const create = () =>
    screen
      .getByText("Crear", { selector: "button span" })
      .closest("button") as HTMLElement;
  const name = () => screen.getByLabelText("Nombre del personaje");

  it("CharacterCreateScreen: validate disabled while name invalid", async () => {
    await open();
    expect(
      screen.getByRole("heading", { name: "Crea tu personaje" }),
    ).toBeTruthy();
    expect(create().getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(name(), { target: { value: "aa-a" } });
    expect(screen.getByText("Sin tres letras iguales seguidas")).toBeTruthy();
    expect(create().getAttribute("aria-disabled")).toBe("true");
    fireEvent.change(name(), { target: { value: "superadmin" } });
    expect(screen.getByText("Ese nombre no está permitido")).toBeTruthy();
    fireEvent.change(name(), { target: { value: "Aeren" } });
    expect(create().getAttribute("aria-disabled")).toBeNull();
  });

  it("CharacterCreateScreen: reset color sets -1", async () => {
    const source = await open();
    fireEvent.click(screen.getByRole("radio", { name: "Sadida" }));
    fireEvent.click(screen.getByRole("button", { name: "Femenino" }));
    const zone1 = screen.getByRole("group", { name: "Color 1" });
    fireEvent.click(
      zone1.querySelector('[aria-label="#5a3a22"]') as HTMLElement,
    );
    const zone3 = screen.getByRole("group", { name: "Color 3" });
    fireEvent.click(
      zone3.querySelector('[aria-label="#2f6db0"]') as HTMLElement,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Color 3 por defecto" }),
    );
    fireEvent.change(name(), { target: { value: "Aeren" } });
    fireEvent.click(create());
    expect(source.intents).toEqual([
      {
        type: "createCharacter",
        name: "Aeren",
        classId: 10,
        sex: 1,
        colors: [0x5a3a22, -1, -1],
      },
    ]);
  });

  it("CharacterCreateScreen: random name fills field from APK", async () => {
    const source = await open();
    fireEvent.click(screen.getByRole("button", { name: "Nombre al azar" }));
    expect(source.intents).toEqual([{ type: "requestRandomName" }]);
    await act(async () => source.set(charPick({ randomName: "Bouftou" })));
    expect((name() as HTMLInputElement).value).toBe("Bouftou");
    // `AAEa`: nombre en uso o no válido bajo el campo.
    fireEvent.click(create());
    await act(async () =>
      source.set(charPick({ randomName: "Bouftou", lastCreateError: "a" })),
    );
    expect(screen.getByText("Nombre ya usado o no válido.")).toBeTruthy();
  });

  it("CharacterCreateScreen: the same server error twice is shown twice", async () => {
    const source = await open();
    fireEvent.change(name(), { target: { value: "Aeren" } });
    fireEvent.click(create());
    // La intención borra el error anterior y llega `AAEa`.
    await act(async () => source.set(charPick({ lastCreateError: null })));
    await act(async () => source.set(charPick({ lastCreateError: "a" })));
    expect(screen.getByText("Nombre ya usado o no válido.")).toBeTruthy();
    fireEvent.change(name(), { target: { value: "Bouftou" } });
    expect(screen.queryByText("Nombre ya usado o no válido.")).toBeNull();
    fireEvent.click(create());
    expect(create().getAttribute("aria-busy")).toBe("true");
    await act(async () => source.set(charPick({ lastCreateError: null })));
    await act(async () => source.set(charPick({ lastCreateError: "a" })));
    expect(screen.getByText("Nombre ya usado o no válido.")).toBeTruthy();
    expect(create().getAttribute("aria-busy")).toBeNull();
  });
});
