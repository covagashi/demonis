import { describe, expect, it } from "vitest";

import {
  blankEditTexts,
  subtitleCalls,
  subtitleSpans,
} from "../../src/data/cinematics";

// Recorte de `ffdec -swf2xml` de `clips/cinematics/8.swf`: dos campos en la línea principal (el
// primero vive del fotograma 1 al 2, el segundo nace en el 3) y un campo dentro de un sprite, que
// no cuenta.
const XML = `<swf>
  <tags>
    <item type="DefineEditTextTag" characterID="8" initialText="Dans ce Monde, il existe 6 talismans\\r" variableName="">
      <bounds type="RECT"/>
    </item>
    <item type="PlaceObject2Tag" characterId="8" depth="12" name="_tfSubtitle" placeFlagMove="false">
      <matrix type="MATRIX"/>
    </item>
    <item type="DefineSpriteTag" spriteId="9">
      <subTags>
        <item type="PlaceObject2Tag" characterId="1" depth="12" name="_tfSubtitle" placeFlagMove="false"/>
        <item type="ShowFrameTag"/>
      </subTags>
    </item>
    <item type="ShowFrameTag"/>
    <item type="ShowFrameTag"/>
    <item type="RemoveObject2Tag" depth="12"/>
    <item type="PlaceObject2Tag" characterId="14" depth="12" name="_tfCenterTitle" placeFlagMove="false"/>
    <item type="ShowFrameTag"/>
    <item type="ShowFrameTag"/>
    <item type="ShowFrameTag"/>
  </tags>
</swf>`;

describe("cinematics: subtítulos (sprint 53, E13)", () => {
  it("vacía el texto inicial de los campos de edición", () => {
    const out = blankEditTexts(XML);
    expect(out).toContain('characterID="8" initialText="" variableName=""');
    expect(out).not.toContain("Dans ce Monde");
  });

  it("lee las llamadas onSubtitle de cada fotograma", () => {
    const calls = subtitleCalls(
      new Map([
        [427, "this.cinematic.onSubtitle(_tfSubtitle,2);"],
        [1, "this.cinematic.onSubtitle(_tfSubtitle,1);"],
        [9, "stop();"],
      ]),
    );
    expect(calls).toEqual([
      { frame: 1, n: 1 },
      { frame: 427, n: 2 },
    ]);
  });

  it("une cada campo con su llamada y su vida en fotogramas", () => {
    const spans = subtitleSpans(
      XML,
      [
        { frame: 1, n: 1 },
        { frame: 3, n: 8 },
      ],
      5,
    );
    expect(spans).toEqual([
      { n: 1, from: 1, to: 2 },
      { n: 8, from: 3, to: 5, center: true },
    ]);
  });

  it("falla si un campo no tiene su onSubtitle", () => {
    expect(() => subtitleSpans(XML, [{ frame: 1, n: 1 }], 5)).toThrow(
      /sin onSubtitle/u,
    );
  });
});
