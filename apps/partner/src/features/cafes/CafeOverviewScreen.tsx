'use client';

import { formatIstDate, formatIstTime, type CafeClosure, type PartnerCafe } from '@gog/domain';

import { CAFE_STATUS_LABELS, formatOnOff } from '@/lib/format';

import { CafeScreen } from './CafeScreen';
import { appBookingsMeaning, copy, ROLE_SENTENCE, STATUS_MEANING } from './copy';
import { DetailsSummary, HoursSummary, Panel, StationsSummary } from './summaries';

function StateOf({ label, value, meaning }: { label: string; value: string; meaning: string }) {
  return (
    <div className="panel">
      <dt className="text-muted text-sm">{label}</dt>
      <dd>
        <span className="font-display block text-lg font-bold">{value}</span>
        <span className="text-muted mt-1 block text-sm">{meaning}</span>
      </dd>
    </div>
  );
}

function Closures({ closures }: { closures: CafeClosure[] }) {
  return (
    <ul className="grid gap-2">
      {closures.map(({ id, startsAt, endsAt, note }) => (
        <li key={id}>
          {formatIstDate(startsAt)}, {formatIstTime(startsAt)} – {formatIstDate(endsAt)},{' '}
          {formatIstTime(endsAt)}
          {note === null ? null : <span className="text-muted block">{note}</span>}
        </li>
      ))}
    </ul>
  );
}

function Overview({ cafe }: { cafe: PartnerCafe }) {
  return (
    <>
      <h1 className="page-title">{cafe.name}</h1>
      <p className="text-muted mt-1">
        {cafe.area.name}, {cafe.area.cityName}. {ROLE_SENTENCE[cafe.role]}
      </p>
      <dl className="mt-6 grid gap-3 md:grid-cols-2">
        <StateOf
          label="Status"
          value={CAFE_STATUS_LABELS[cafe.status]}
          meaning={STATUS_MEANING[cafe.status]}
        />
        <StateOf
          label={copy.appBookings}
          value={formatOnOff(cafe.appBookingsEnabled)}
          meaning={appBookingsMeaning(cafe.appBookingsEnabled)}
        />
      </dl>
      <div className="mt-3 grid items-start gap-3 md:grid-cols-2">
        <div className="grid gap-3">
          <Panel title={copy.detailsTitle}>
            <DetailsSummary cafe={cafe} />
          </Panel>
          <Panel title={copy.hoursTitle}>
            <HoursSummary hours={cafe.hours} />
          </Panel>
        </div>
        <div className="grid gap-3">
          <Panel title={copy.stationsTitle}>
            <StationsSummary tiers={cafe.tiers} />
          </Panel>
          {cafe.closures.length === 0 ? null : (
            <Panel title={copy.closuresTitle}>
              <Closures closures={cafe.closures} />
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}

/** One cafe as its own people see it, to read only: the editors have their own pages. */
export function CafeOverviewScreen() {
  return <CafeScreen>{(cafe) => <Overview cafe={cafe} />}</CafeScreen>;
}
