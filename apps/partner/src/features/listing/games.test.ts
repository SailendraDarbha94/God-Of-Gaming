import { bengaluru } from '@gog/data/fixtures';
import { describe, expect, it } from 'vitest';

import { groupGames } from './games';

describe('groupGames', () => {
  it("puts the cafe's own kinds first and a game under each of its kinds", () => {
    const groups = groupGames(bengaluru.games, new Set(['ps5'] as const), '');
    expect(groups[0]?.kind).toBe('ps5');
    const withGta = groups.filter((group) => group.games.some((game) => game.slug === 'gta-v'));
    expect(withGta.map((group) => group.kind)).toEqual(['ps5', 'pc', 'xbox']);
  });

  it('keeps only the kinds that hold a match', () => {
    const groups = groupGames(bengaluru.games, new Set(), ' MARIO ');
    expect(groups.map((group) => [group.label, group.games.length])).toEqual([
      ['Nintendo Switch', 1],
    ]);
  });
});
