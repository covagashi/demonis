// @vitest-environment jsdom
/** Sprint 42: aviso de agradecimiento al llegar un `EYD`. */

import { reduce } from "@dc/game-core";
import { DEFAULT_PARSE_CONTEXT, parseServer } from "@dc/protocol";
import { SessionProvider } from "@dc/ui";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { DonationNotice } from "../../src/renderer/donations/DonationNotice";
import { fakeSource, stateWith } from "./shell/harness";

afterEach(cleanup);

const eyd = (line: string) => parseServer(line, DEFAULT_PARSE_CONTEXT);

describe("DonationNotice", () => {
  it("DonationNotice: thanks for each EYD and can be dismissed", () => {
    const source = fakeSource(stateWith("world", null));
    render(
      <SessionProvider source={source}>
        <DonationNotice />
      </SessionProvider>,
    );
    expect(screen.queryByRole("status")).toBeNull();

    act(() => {
      source.set(reduce(source.activeState() as never, eyd("EYD500|850"), 0));
    });
    expect(screen.getByRole("status").textContent).toContain(
      "Gracias por tu apoyo: +500 puntos de tienda. Saldo: 850.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Vale" }));
    expect(screen.queryByRole("status")).toBeNull();

    // Otro EYD lo vuelve a enseñar.
    act(() => {
      source.set(reduce(source.activeState() as never, eyd("EYD100|950"), 0));
    });
    expect(screen.getByRole("status").textContent).toContain("+100 puntos");
  });
});
