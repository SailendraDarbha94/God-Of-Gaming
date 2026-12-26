import {
  CafeInvite,
  CafeMember,
  CafeMemberRole,
  CafeStatus,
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
