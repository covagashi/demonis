import { encodeJavaUrlQuery } from "../util/javaUrl";

/**
 * Comando `.succes` (sprint 27, T3). El emisor devuelve el **texto del comando**, no la línea de
 * red: `BM*|<texto>|` lo arma la cola de comandos de `game-core`
 * (`feature/achievements/AchievementRuntime.java:202-220`).
 */
export type AchievementArgs =
  | { kind: "open" }
  | {
      kind: "list";
      page: number;
      category: number;
      filter: number;
      query?: string;
    }
  | { kind: "detail"; id: number }
  | { kind: "claim"; id: number }
  | { kind: "rewards" }
  | { kind: "claimBatch"; ids: readonly number[] }
  | { kind: "pinned"; ids: readonly number[] };

function whole(value: number, what: string): string {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`.succes ${what}: entero invalido ${value}`);
  }
  return String(value);
}

// AchievementRuntime.java:210-217
export function achievementCommand(args: AchievementArgs): string {
  switch (args.kind) {
    case "open":
      return ".succes";
    case "list": {
      const base = `.succes ${whole(args.page, "page")} ${whole(args.category, "category")} ${whole(args.filter, "filter")}`;
      const query = args.query ?? "";
      return query === "" ? base : `${base} ${encodeJavaUrlQuery(query)}`;
    }
    case "detail":
      return `.succes voir ${whole(args.id, "id")}`;
    case "claim":
      return `.succes recuperer ${whole(args.id, "id")}`;
    case "rewards":
      return ".succes recompenses";
    case "claimBatch":
      return `.succes lot ${args.ids.map((id) => whole(id, "id")).join(",")}`;
    case "pinned":
      return `.succes suivis ${args.ids.map((id) => whole(id, "id")).join(",")}`;
  }
}
