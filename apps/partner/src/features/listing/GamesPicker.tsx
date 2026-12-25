'use client';

import type { Game, PartnerCafe } from '@gog/domain';
import { useId, useState } from 'react';

import { Checkbox } from '@/components/form/fields';
import { SaveRow } from '@/components/form/SaveRow';
import { useDraft } from '@/components/form/useForm';
import { Skeleton } from '@/components/Skeleton';
import { saveErrorMessage } from '@/lib/save-error';

import { chosenGames, copy } from './copy';
import { groupGames } from './games';
import { useGames, useSaveGames } from './queries';

function Picker({ cafe, games }: { cafe: PartnerCafe; games: Game[] }) {
  const filterId = useId();
  const [filter, setFilter] = useState('');
  const { draft, isEdited, edit, release } = useDraft({ gameIds: cafe.gameIds });
  const save = useSaveGames(cafe.id);
  const { gameIds } = draft;
  const groups = groupGames(games, new Set(cafe.tiers.map((tier) => tier.kind)), filter);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending) {
          save.mutate(gameIds, {
            onSuccess: () => {
              release(draft);
            },
          });
        }
      }}
    >
      <label htmlFor={filterId} className="block text-sm font-semibold">
        {copy.gamesFilter}
      </label>
      <input
        id={filterId}
        type="search"
        autoComplete="off"
        value={filter}
        onChange={(event) => {
          setFilter(event.target.value);
        }}
        // Enter would save the form, half way through looking for a game.
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
          }
        }}
        className="field mt-2"
      />
      {groups.length === 0 ? <p className="text-muted mt-4 text-sm">{copy.noGames}</p> : null}
      {groups.map((group) => (
        <fieldset key={group.kind} className="mt-4">
          <legend className="text-sm font-semibold">{group.label}</legend>
          <div className="grid sm:grid-cols-2">
            {group.games.map((game) => (
              <Checkbox
                key={game.id}
                label={game.name}
                isChecked={gameIds.includes(game.id)}
                onChange={(isChecked) => {
                  edit({
                    gameIds: isChecked
                      ? [...gameIds, game.id]
                      : gameIds.filter((id) => id !== game.id),
                  });
                }}
              />
            ))}
          </div>
        </fieldset>
      ))}
      <SaveRow
        isPending={save.isPending}
        isEdited={isEdited}
        isSaved={save.isSuccess}
        error={save.isError ? saveErrorMessage(save.error) : null}
      >
        <p className="text-sm">{chosenGames(gameIds.length)}</p>
      </SaveRow>
    </form>
  );
}

/** Which games the cafe has, ticked in the public list. */
export function GamesPicker({ cafe }: { cafe: PartnerCafe }) {
  const games = useGames();
  if (games.data === undefined) {
    return games.isError ? (
      <p role="alert" className="text-danger text-sm">
        {copy.gamesFailed}
      </p>
    ) : (
      <Skeleton label={copy.loadingGames} />
    );
  }
  return <Picker cafe={cafe} games={games.data} />;
}

/** The same list to read only. */
export function GamesSummary({ cafe }: { cafe: PartnerCafe }) {
  const games = useGames();
  const names = (games.data ?? [])
    .filter((game) => cafe.gameIds.includes(game.id))
    .map((game) => game.name);
  if (games.isError) {
    return <p className="text-muted">{copy.gamesFailed}</p>;
  }
  return <p>{names.length === 0 ? copy.noGamesChosen : names.join(', ')}</p>;
}
