import type { Cafe, Game } from './entities';
import type { PartnerCafe } from './partner';

/** What `set_cafe_status` can find missing, in its order and by its names (`GG014`, spec 03). */
export type PublishRequirement =
  'owner_terms' | 'hours' | 'stations' | 'live_city' | 'not_suspended';

/** What still keeps this cafe from being listed; empty when it is ready. */
export function publishChecklist(
  cafe: Pick<PartnerCafe, 'terms' | 'hours' | 'tiers' | 'area' | 'suspendedAt'>,
): PublishRequirement[] {
  return unmet([
    ['owner_terms', cafe.terms !== null],
    ['hours', cafe.hours.length > 0],
    ['stations', cafe.tiers.some((tier) => tier.stations.some((station) => station.isActive))],
    ['live_city', cafe.area.cityIsLive],
    ['not_suspended', cafe.suspendedAt === null],
  ]);
}

/** What `set_app_bookings` can find missing when it switches them on, by the same names. */
export type AppBookingsRequirement = 'listed' | 'pledged_station' | 'not_suspended' | 'approved';

/**
 * What still keeps the caller from switching this cafe's app bookings on. An operator needs no approval,
 * so that they can be on for the test booking the approval waits for (ADR 0016).
 */
export function appBookingsChecklist(
  cafe: Pick<PartnerCafe, 'status' | 'tiers' | 'suspendedAt' | 'appBookingsApprovedAt' | 'role'>,
): AppBookingsRequirement[] {
  return unmet([
    ['listed', cafe.status === 'live'],
    [
      'pledged_station',
      cafe.tiers.some((tier) =>
        tier.stations.some((station) => station.isActive && station.isAppBookable),
      ),
    ],
    ['not_suspended', cafe.suspendedAt === null],
    ['approved', cafe.role === 'operator' || cafe.appBookingsApprovedAt !== null],
  ]);
}

/** What `operator_approve_app_bookings` can find missing. */
export type ApprovalRequirement = 'counter_test';

/** Approval waits for an app booking that was checked in at the counter and completed. */
export function approvalChecklist(
  cafe: Pick<PartnerCafe, 'counterTestedAt'>,
): ApprovalRequirement[] {
  return unmet([['counter_test', cafe.counterTestedAt !== null]]);
}

function unmet<T>(requirements: [T, boolean][]): T[] {
  return requirements.filter(([, isMet]) => !isMet).map(([requirement]) => requirement);
}

/**
 * The cafe as the website and the player app would show it once listed, whatever its status now.
 * `games` is every game there is; an id it lacks is dropped.
 */
export function previewCafe(cafe: PartnerCafe, games: readonly Game[]): Cafe {
  const { area, tiers, gameIds } = cafe;
  return {
    id: cafe.id,
    slug: cafe.slug,
    name: cafe.name,
    status: cafe.status,
    city: { slug: area.citySlug, name: area.cityName },
    area: { slug: area.slug, name: area.name },
    addressLine: cafe.addressLine,
    lat: cafe.lat,
    lng: cafe.lng,
    description: cafe.description,
    amenities: cafe.amenities,
    whatsapp: cafe.whatsapp,
    mapsUrl: cafe.mapsUrl,
    appBookingsEnabled: cafe.appBookingsEnabled,
    appNoticeMinutes: cafe.appNoticeMinutes,
    noShowGraceMinutes: cafe.noShowGraceMinutes,
    images: cafe.images,
    hours: cafe.hours,
    tiers: tiers.map(({ stations, ...tier }) => {
      const active = stations.filter((station) => station.isActive);
      return {
        ...tier,
        cafeId: cafe.id,
        stationCount: active.length,
        bookableStationCount: active.filter((station) => station.isAppBookable).length,
      };
    }),
    games: games.filter((game) => gameIds.includes(game.id)),
  };
}
