import { describe, expect, it } from "vitest";

import { parseItemPrices } from "../../src/data/item-prices";

const SQL = `
CREATE TABLE \`item_template\` (
  \`id\` int(11) NOT NULL DEFAULT -1,
  \`type\` int(11) NOT NULL DEFAULT -1,
  \`name\` varchar(500) NOT NULL DEFAULT '',
  \`level\` int(11) NOT NULL DEFAULT 1,
  \`prix\` int(11) NOT NULL DEFAULT 0 COMMENT 'prix de vente PAR un Npc',
  \`conditions\` varchar(100) NOT NULL DEFAULT '',
  PRIMARY KEY (\`id\`)
) ENGINE=MyISAM;
INSERT INTO \`other\` VALUES
(1,2,'x',3,999,'');
INSERT INTO \`item_template\` VALUES
(311,15,'Agua',1,40,''),
(2,12,'Pan de Amakna',1,250,'PL>5'),
(10,1,'Anillo (raro), \\'x\\' y ''dos''',1,7,'a,b)(c'),
(6857,37,'Línea
partida',1,1000,'');
INSERT INTO \`item_template\` VALUES
(8519,69,'Gâtrool',5,200,''),
(9,1,'Gratis',1,0,'');
INSERT INTO \`item_template\` VALUES (-5,1,'Neg',1,12,'');
INSERT INTO \`otra\` VALUES
(77,2,'y',3,555,'');
`;

describe("item-prices", () => {
  it("lee id y prix de los INSERT de item_template", () => {
    const out = parseItemPrices(SQL);
    expect(out).toEqual({
      "-5": 12,
      "2": 250,
      "9": 0,
      "10": 7,
      "311": 40,
      "6857": 1000,
      "8519": 200,
    });
  });

  it("ordena las claves de forma determinista", () => {
    expect(Object.keys(parseItemPrices(SQL))).toEqual([
      "2",
      "9",
      "10",
      "311",
      "6857",
      "8519",
      "-5",
    ]);
  });
});
