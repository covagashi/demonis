import { describe, expect, it } from "vitest";

import {
  missingItemStats,
  parseItemStats,
} from "../../src/data/itemstats-extra";

const SQL = `
CREATE TABLE \`item_template\` (
  \`id\` int(11) NOT NULL DEFAULT -1,
  \`type\` int(11) NOT NULL DEFAULT -1,
  \`name\` varchar(500) NOT NULL DEFAULT '',
  \`statsTemplate\` varchar(500) NOT NULL DEFAULT '',
  \`prix\` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (\`id\`)
) ENGINE=MyISAM;
INSERT INTO \`item_template\` VALUES
(2,12,'Poción (rara), \\'x\\'','3b1#0#0#9,3d7#258#1#64',0),
(4,94,'Mimibiote','',1),
(7808,97,'Alma','7d#1#32#0#1d50+0,77#1#50#0#1d80+0',5);
INSERT INTO \`item_template\` VALUES
(1333,26,'Otro','2bc#0#0#0#0d0+0',9);
`;

describe("itemstats-extra", () => {
  it("reads statsTemplate from every INSERT", () => {
    const stats = parseItemStats(SQL);
    expect(stats.get(2)).toBe("3b1#0#0#9,3d7#258#1#64");
    expect(stats.get(4)).toBe("");
    expect(stats.get(1333)).toBe("2bc#0#0#0#0d0+0");
    expect(stats.size).toBe(4);
  });

  it("keeps only models missing from ISTA with a non empty reference, sorted by id", () => {
    const extra = missingItemStats(parseItemStats(SQL), {
      "2": "3b1#0#0#9",
    });
    expect(extra).toEqual({
      "1333": "2bc#0#0#0#0d0+0",
      "7808": "7d#1#32#0#1d50+0,77#1#50#0#1d80+0",
    });
    expect(Object.keys(extra)).toEqual(["1333", "7808"]);
  });
});
