import {
  BlockKind,
  bookingCode,
  BookingSource,
  BookingStatus,
  CafeInvite,
  CafeMember,
  CafeMemberRole,
  CafeStatus,
  PartnerBooking,
  PartnerCafe,
  PartnerCafeSummary,
  PartnerRole,
  StationKind,
} from '@gog/domain';
import { z } from 'zod';
import { InstantColumn, TimeColumn } from '../columns';
import { parseOrThrow } from '../parse';
import type { AcceptedInvite } from './repositories';

/**
 * The partner functions' rows and the `partner_cafe` document to domain objects (spec 04 §Partner), in
 * the same two steps as the catalog mappers: the recorded shape first, then the domain schema. The
 * functions order every list, so nothing is sorted here.
 */

const AcceptedInviteRow = z.object({ cafe_id: z.string(), role: CafeMemberRole });

const PartnerCafesRow = z.object({
  cafe_id: z.string(),
  slug: z.string(),
  name: z.string(),
  status: CafeStatus,
  area_name: z.string(),
  role: PartnerRole,
  app_bookings_enabled: z.boolean(),
  unacknowledged_count: z.number(),
});

const PartnerCafeMembersRow = z.object({
  user_id: z.string(),
  role: CafeMemberRole,
  display_name: z.string().nullable(),
  phone_last4: z.string(),
  joined_at: InstantColumn,
  is_self: z.boolean(),
});

const PartnerCafeInvitesRow = z.object({
  invite_id: z.string(),
  phone: z.string(),
  role: CafeMemberRole,
  invited_at: InstantColumn,
  expires_at: InstantColumn,
});

/** The generated types mark every view column nullable, so this states what a real row always carries. */
const PartnerBookingDetailsRow = z.object({
  id: z.string(),
  cafe_id: z.string(),
  cafe_name: z.string(),
  tier_id: z.string(),
  tier_name: z.string(),
  tier_kind: StationKind,
  source: BookingSource,
  block_kind: BlockKind.nullable(),
  note: z.string().nullable(),
  status: BookingStatus,
  starts_at: InstantColumn,
  ends_at: InstantColumn,
  seat_count: z.number(),
  player_count: z.number().nullable(),
  hourly_rate_paise: z.number(),
  total_paise: z.number(),
  hold_expires_at: InstantColumn.nullable(),
  created_at: InstantColumn,
  acknowledged_at: InstantColumn.nullable(),
  checked_in_at: InstantColumn.nullable(),
  closed_at: InstantColumn.nullable(),
  cancel_reason: z.string().nullable(),
  no_show_grace_minutes: z.number().nullable(),
  seats: z.array(
    z.object({
      station_id: z.string(),
      station_label: z.string(),
      starts_at: InstantColumn,
      ends_at: InstantColumn,
      released_at: InstantColumn.nullable(),
    }),
  ),
});

const PartnerCafeDocument = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  status: CafeStatus,
  first_published_at: InstantColumn.nullable(),
  role: PartnerRole,
  area: z.object({
    id: z.string(),
    slug: z.string(),
    name: z.string(),
    city_slug: z.string(),
    city_name: z.string(),
    city_is_live: z.boolean(),
  }),
  address_line: z.string(),
  lat: z.number(),
  lng: z.number(),
  description: z.string(),
  amenities: z.array(z.string()),
  whatsapp: z.string().nullable(),
  maps_url: z.string().nullable(),
  app_bookings_enabled: z.boolean(),
  app_bookings_approved_at: InstantColumn.nullable(),
  suspended_at: InstantColumn.nullable(),
  counter_tested_at: InstantColumn.nullable(),
  app_notice_minutes: z.number(),
  no_show_grace_minutes: z.number(),
  images: z.array(
    z.object({ id: z.string(), url: z.string(), alt: z.string(), sort_order: z.number() }),
  ),
  hours: z.array(
    z.object({
      weekday: z.number(),
      opens_at: TimeColumn,
      closes_at: TimeColumn,
      is_overnight: z.boolean(),
    }),
  ),
  tiers: z.array(
    z.object({
      id: z.string(),
      kind: StationKind,
      name: z.string(),
      description: z.string().nullable(),
      hourly_rate_paise: z.number(),
      group_rates_paise: z.array(z.number()),
      specs: z.record(z.string(), z.string()),
      sort_order: z.number(),
      stations: z.array(
        z.object({
          id: z.string(),
          label: z.string(),
          is_active: z.boolean(),
          is_app_bookable: z.boolean(),
        }),
      ),
    }),
  ),
  game_ids: z.array(z.string()),
  closures: z.array(
    z.object({
      id: z.string(),
      starts_at: InstantColumn,
      ends_at: InstantColumn,
      note: z.string().nullable(),
    }),
  ),
  terms: z.object({ version: z.string(), accepted_at: InstantColumn }).nullable(),
});

export function toAcceptedInvite(row: unknown): AcceptedInvite {
  const r = parseOrThrow(AcceptedInviteRow, row, 'accept_cafe_invites row');
  return { cafeId: r.cafe_id, role: r.role };
}

export function toPartnerCafeSummary(row: unknown): PartnerCafeSummary {
  const r = parseOrThrow(PartnerCafesRow, row, 'partner_cafes row');
  return parseOrThrow(
    PartnerCafeSummary,
    {
      id: r.cafe_id,
      slug: r.slug,
      name: r.name,
      status: r.status,
      areaName: r.area_name,
      role: r.role,
      appBookingsEnabled: r.app_bookings_enabled,
      unacknowledgedCount: r.unacknowledged_count,
    },
    'PartnerCafeSummary',
  );
}

export function toCafeMember(row: unknown): CafeMember {
  const r = parseOrThrow(PartnerCafeMembersRow, row, 'partner_cafe_members row');
  return parseOrThrow(
    CafeMember,
    {
      userId: r.user_id,
      role: r.role,
      displayName: r.display_name,
      phoneLast4: r.phone_last4,
      joinedAt: r.joined_at,
      isSelf: r.is_self,
    },
    'CafeMember',
  );
}

export function toCafeInvite(row: unknown): CafeInvite {
  const r = parseOrThrow(PartnerCafeInvitesRow, row, 'partner_cafe_invites row');
  return parseOrThrow(
    CafeInvite,
    {
      id: r.invite_id,
      phone: r.phone,
      role: r.role,
      invitedAt: r.invited_at,
      expiresAt: r.expires_at,
    },
    'CafeInvite',
  );
}

/** A `partner_booking_details` row, which the counter and operator functions return. */
export function toPartnerBooking(row: unknown): PartnerBooking {
  const r = parseOrThrow(PartnerBookingDetailsRow, row, 'partner_booking_details row');
  return parseOrThrow(
    PartnerBooking,
    {
      id: r.id,
      code: bookingCode(r.id),
      cafe: { id: r.cafe_id, name: r.cafe_name },
      tier: { id: r.tier_id, name: r.tier_name, kind: r.tier_kind },
      source: r.source,
      blockKind: r.block_kind,
      note: r.note,
      status: r.status,
      startsAt: r.starts_at,
      endsAt: r.ends_at,
      seatCount: r.seat_count,
      playerCount: r.player_count,
      hourlyRatePaise: r.hourly_rate_paise,
      totalPaise: r.total_paise,
      holdExpiresAt: r.hold_expires_at,
      createdAt: r.created_at,
      acknowledgedAt: r.acknowledged_at,
      checkedInAt: r.checked_in_at,
      closedAt: r.closed_at,
      cancelReason: r.cancel_reason,
      noShowGraceMinutes: r.no_show_grace_minutes,
      seats: r.seats.map((seat) => ({
        stationId: seat.station_id,
        stationLabel: seat.station_label,
        startsAt: seat.starts_at,
        endsAt: seat.ends_at,
        releasedAt: seat.released_at,
      })),
    },
    'PartnerBooking',
  );
}

export function toPartnerCafe(document: unknown): PartnerCafe {
  const d = parseOrThrow(PartnerCafeDocument, document, 'partner_cafe document');
  return parseOrThrow(
    PartnerCafe,
    {
      id: d.id,
      slug: d.slug,
      name: d.name,
      status: d.status,
      firstPublishedAt: d.first_published_at,
      role: d.role,
      area: {
        id: d.area.id,
        slug: d.area.slug,
        name: d.area.name,
        citySlug: d.area.city_slug,
        cityName: d.area.city_name,
        cityIsLive: d.area.city_is_live,
      },
      addressLine: d.address_line,
      lat: d.lat,
      lng: d.lng,
      description: d.description,
      amenities: d.amenities,
      whatsapp: d.whatsapp,
      mapsUrl: d.maps_url,
      appBookingsEnabled: d.app_bookings_enabled,
      appBookingsApprovedAt: d.app_bookings_approved_at,
      suspendedAt: d.suspended_at,
      counterTestedAt: d.counter_tested_at,
      appNoticeMinutes: d.app_notice_minutes,
      noShowGraceMinutes: d.no_show_grace_minutes,
      images: d.images.map((image) => ({
        id: image.id,
        url: image.url,
        alt: image.alt,
        sortOrder: image.sort_order,
      })),
      hours: d.hours.map((hours) => ({
        weekday: hours.weekday,
        opensAt: hours.opens_at,
        closesAt: hours.closes_at,
        isOvernight: hours.is_overnight,
      })),
      tiers: d.tiers.map((tier) => ({
        id: tier.id,
        kind: tier.kind,
        name: tier.name,
        description: tier.description,
        hourlyRatePaise: tier.hourly_rate_paise,
        groupRatesPaise: tier.group_rates_paise,
        specs: tier.specs,
        sortOrder: tier.sort_order,
        stations: tier.stations.map((station) => ({
          id: station.id,
          tierId: tier.id,
          label: station.label,
          isActive: station.is_active,
          isAppBookable: station.is_app_bookable,
        })),
      })),
      gameIds: d.game_ids,
      closures: d.closures.map((closure) => ({
        id: closure.id,
        startsAt: closure.starts_at,
        endsAt: closure.ends_at,
        note: closure.note,
      })),
      terms:
        d.terms === null ? null : { version: d.terms.version, acceptedAt: d.terms.accepted_at },
    },
    'PartnerCafe',
  );
}
