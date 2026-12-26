import { copy } from './copy';
import type { FloorTier } from './floor';
import { StationRow } from './StationRow';

/** Every station, tier by tier. */
export function FloorView({ tiers }: { tiers: FloorTier[] }) {
  if (tiers.every(({ stations }) => stations.length === 0)) {
    return <p className="text-muted">{copy.noStations}</p>;
  }
  return (
    <div className="grid gap-3">
      {tiers.map(({ tier, stations }) =>
        stations.length === 0 ? null : (
          <section key={tier.id} className="panel">
            <h3 className="panel-title">{tier.name}</h3>
            <ul className="divide-border mt-1 divide-y">
              {stations.map((onFloor) => (
                <StationRow key={onFloor.station.id} {...onFloor} />
              ))}
            </ul>
          </section>
        ),
      )}
    </div>
  );
}
