import type {
  AppBookingRulesInput,
  CafeDetailsInput,
  CafeStatus,
  ClosureInput,
  NewCafeInput,
  OpeningHours,
  Slug,
  StationInput,
  TierInput,
} from '@gog/domain';
import { PartnerError, Uuid } from '@gog/domain';
import { z } from 'zod';
import type { DataClient } from '../client';
import { parseOrThrow } from '../parse';
import { partnerFailure } from './errors';
import type { ListingRepository } from './repositories';
import { deleteCafeImageFile, uploadCafeImage } from './supabase-images';

/**
 * The listing and publishing functions of spec 03, which hold every rule (ADR 0015). An argument whose
 * value is null is left out, so the function's `default null` applies: the generated `Args` type such
 * parameters as optional and never as nullable.
 */
export class SupabaseListingRepository implements ListingRepository {
  constructor(private readonly client: DataClient) {}

  async createCafe(input: NewCafeInput): Promise<Uuid> {
    const { data, error } = await this.client.rpc('operator_create_cafe', {
      p_slug: input.slug,
      p_name: input.name,
      p_area_id: input.areaId,
      p_address_line: input.addressLine,
      p_lat: input.lat,
      p_lng: input.lng,
    });
    if (error !== null) {
      throw partnerFailure('operator_create_cafe', error);
    }
    return parseOrThrow(Uuid, data, 'operator_create_cafe result');
  }

  async setSlug(cafeId: Uuid, slug: Slug): Promise<void> {
    const { error } = await this.client.rpc('operator_set_cafe_slug', {
      p_cafe_id: cafeId,
      p_slug: slug,
    });
    if (error !== null) {
      throw partnerFailure('operator_set_cafe_slug', error);
    }
  }

  async updateDetails(cafeId: Uuid, input: CafeDetailsInput): Promise<void> {
    const { error } = await this.client.rpc('update_cafe_details', {
      p_cafe_id: cafeId,
      p_name: input.name,
      p_area_id: input.areaId,
      p_address_line: input.addressLine,
      p_lat: input.lat,
      p_lng: input.lng,
      p_description: input.description,
      p_amenities: input.amenities,
      ...(input.whatsapp === null ? {} : { p_whatsapp: input.whatsapp }),
      ...(input.mapsUrl === null ? {} : { p_maps_url: input.mapsUrl }),
    });
    if (error !== null) {
      throw partnerFailure('update_cafe_details', error);
    }
  }

  async saveTier(cafeId: Uuid, input: TierInput): Promise<Uuid> {
    const { data, error } = await this.client.rpc('save_station_tier', {
      p_cafe_id: cafeId,
      p_kind: input.kind,
      p_name: input.name,
      p_hourly_rate_paise: input.hourlyRatePaise,
      p_group_rates_paise: input.groupRatesPaise,
      p_specs: input.specs,
      p_sort_order: input.sortOrder,
      ...(input.id === null ? {} : { p_tier_id: input.id }),
      ...(input.description === null ? {} : { p_description: input.description }),
    });
    if (error !== null) {
      throw partnerFailure('save_station_tier', error);
    }
    return parseOrThrow(Uuid, data, 'save_station_tier result');
  }

  async deleteTier(tierId: Uuid): Promise<void> {
    const { error } = await this.client.rpc('delete_station_tier', { p_tier_id: tierId });
    if (error !== null) {
      throw partnerFailure('delete_station_tier', error);
    }
  }

  async addStations(tierId: Uuid, labels: string[]): Promise<Uuid[]> {
    const { data, error } = await this.client.rpc('add_stations', {
      p_tier_id: tierId,
      p_labels: labels,
    });
    if (error !== null) {
      throw partnerFailure('add_stations', error);
    }
    return parseOrThrow(z.array(Uuid), data, 'add_stations result');
  }

  async updateStation(stationId: Uuid, input: StationInput): Promise<void> {
    const { error } = await this.client.rpc('update_station', {
      p_station_id: stationId,
      p_label: input.label,
      p_is_app_bookable: input.isAppBookable,
    });
    if (error !== null) {
      throw partnerFailure('update_station', error);
    }
  }

  async deleteStation(stationId: Uuid): Promise<void> {
    const { error } = await this.client.rpc('delete_station', { p_station_id: stationId });
    if (error !== null) {
      throw partnerFailure('delete_station', error);
    }
  }

  async setHours(cafeId: Uuid, hours: OpeningHours[]): Promise<void> {
    const { error } = await this.client.rpc('set_cafe_hours', {
      p_cafe_id: cafeId,
      p_hours: hours.map((row) => ({
        weekday: row.weekday,
        opens_at: row.opensAt,
        closes_at: row.closesAt,
        is_overnight: row.isOvernight,
      })),
    });
    if (error !== null) {
      throw partnerFailure('set_cafe_hours', error);
    }
  }

  async setGames(cafeId: Uuid, gameIds: Uuid[]): Promise<void> {
    const { error } = await this.client.rpc('set_cafe_games', {
      p_cafe_id: cafeId,
      p_game_ids: gameIds,
    });
    if (error !== null) {
      throw partnerFailure('set_cafe_games', error);
    }
  }

  async acceptTerms(cafeId: Uuid, version: string): Promise<void> {
    const { error } = await this.client.rpc('accept_partner_terms', {
      p_cafe_id: cafeId,
      p_terms_version: version,
    });
    if (error !== null) {
      throw partnerFailure('accept_partner_terms', error);
    }
  }

  async setStatus(cafeId: Uuid, status: CafeStatus): Promise<void> {
    const { error } = await this.client.rpc('set_cafe_status', {
      p_cafe_id: cafeId,
      p_status: status,
    });
    if (error !== null) {
      throw partnerFailure('set_cafe_status', error);
    }
  }

  async setStationActive(stationId: Uuid, isActive: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_station_active', {
      p_station_id: stationId,
      p_is_active: isActive,
    });
    if (error !== null) {
      throw partnerFailure('set_station_active', error);
    }
  }

  async setAppBookings(cafeId: Uuid, isEnabled: boolean): Promise<void> {
    const { error } = await this.client.rpc('set_app_bookings', {
      p_cafe_id: cafeId,
      p_enabled: isEnabled,
    });
    if (error !== null) {
      throw partnerFailure('set_app_bookings', error);
    }
  }

  async approveAppBookings(cafeId: Uuid, isApproved: boolean): Promise<void> {
    const { error } = await this.client.rpc('operator_approve_app_bookings', {
      p_cafe_id: cafeId,
      p_approved: isApproved,
    });
    if (error !== null) {
      throw partnerFailure('operator_approve_app_bookings', error);
    }
  }

  async suspendCafe(cafeId: Uuid, isSuspended: boolean): Promise<void> {
    const { error } = await this.client.rpc('operator_suspend_cafe', {
      p_cafe_id: cafeId,
      p_suspended: isSuspended,
    });
    if (error !== null) {
      throw partnerFailure('operator_suspend_cafe', error);
    }
  }

  async setAppBookingRules(cafeId: Uuid, rules: AppBookingRulesInput): Promise<void> {
    const { error } = await this.client.rpc('set_app_booking_rules', {
      p_cafe_id: cafeId,
      p_notice_minutes: rules.noticeMinutes,
      p_no_show_grace_minutes: rules.noShowGraceMinutes,
    });
    if (error !== null) {
      throw partnerFailure('set_app_booking_rules', error);
    }
  }

  async addClosure(input: ClosureInput): Promise<Uuid> {
    const { data, error } = await this.client.rpc('add_cafe_closure', {
      p_cafe_id: input.cafeId,
      p_starts_at: input.startsAt,
      p_ends_at: input.endsAt,
      ...(input.note === null ? {} : { p_note: input.note }),
    });
    if (error !== null) {
      throw partnerFailure('add_cafe_closure', error);
    }
    return parseOrThrow(Uuid, data, 'add_cafe_closure result');
  }

  async removeClosure(closureId: Uuid): Promise<void> {
    const { error } = await this.client.rpc('remove_cafe_closure', { p_closure_id: closureId });
    if (error !== null) {
      throw partnerFailure('remove_cafe_closure', error);
    }
  }

  async addImage(cafeId: Uuid, file: Blob, alt: string): Promise<Uuid> {
    const { url, isRefused } = await uploadCafeImage(this.client, cafeId, file);
    // Also after a refused upload: the function checks the caller's role first, and says what is wrong.
    const { data, error } = await this.client.rpc('add_cafe_image', {
      p_cafe_id: cafeId,
      p_url: url,
      p_alt: alt,
    });
    if (error !== null) {
      const failure = partnerFailure('add_cafe_image', error);
      // Without a clear refusal the photo may be on the listing after all, so its file has to stay.
      if (!isRefused && failure instanceof PartnerError && failure.code !== 'unknown') {
        await deleteCafeImageFile(this.client, url).catch(() => undefined);
      }
      throw failure;
    }
    return parseOrThrow(Uuid, data, 'add_cafe_image result');
  }

  async removeImage(imageId: Uuid): Promise<void> {
    const { data, error } = await this.client.rpc('remove_cafe_image', { p_image_id: imageId });
    if (error !== null) {
      throw partnerFailure('remove_cafe_image', error);
    }
    await deleteCafeImageFile(this.client, parseOrThrow(z.string(), data, 'remove_cafe_image'));
  }

  async reorderImages(cafeId: Uuid, imageIds: Uuid[]): Promise<void> {
    const { error } = await this.client.rpc('reorder_cafe_images', {
      p_cafe_id: cafeId,
      p_image_ids: imageIds,
    });
    if (error !== null) {
      throw partnerFailure('reorder_cafe_images', error);
    }
  }
}
