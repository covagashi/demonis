import { describe, expect, it } from "vitest";
import { buildDockerExecArgs, parseArgs } from "../scripts/db-apply";

describe("db-apply", () => {
  it("db-apply builds the docker exec args without running them", () => {
    expect(buildDockerExecArgs("demonis_login")).toEqual([
      "exec",
      "-i",
      "demonis-mariadb",
      "sh",
      "-c",
      'mariadb -uroot -p"$MARIADB_ROOT_PASSWORD" demonis_login',
    ]);
  });

  it("db-apply defaults to demonis_login and honors --db", () => {
    expect(parseArgs(["a.sql"])).toEqual({
      file: "a.sql",
      db: "demonis_login",
    });
    expect(parseArgs(["a.sql", "--db", "demonis_game"])).toEqual({
      file: "a.sql",
      db: "demonis_game",
    });
  });
});
