import { STATION_KIND_LABELS, StationKind, type Game } from '@gog/domain';

export interface GameGroup {
  kind: StationKind;
  label: string;
  games: Game[];
}

/**
 * The games to choose from, by the kind of station they run on, those this cafe has first. A game for
 * several kinds is in each of them: whoever looks for it does not know where else it is listed.
 */
export function groupGames(
  games: readonly Game[],
  cafeKinds: ReadonlySet<StationKind>,
  filter: string,
): GameGroup[] {
  const wanted = filter.trim().toLowerCase();
  const matching = games.filter((game) => game.name.toLowerCase().includes(wanted));
  const kinds = StationKind.options;
  return [
    ...kinds.filter((kind) => cafeKinds.has(kind)),
    ...kinds.filter((kind) => !cafeKinds.has(kind)),
  ]
    .map((kind) => ({
      kind,
      label: STATION_KIND_LABELS[kind],
      games: matching.filter((game) => game.kinds.includes(kind)),
    }))
    .filter((group) => group.games.length > 0);
}
