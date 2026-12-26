import { isBookable, whatsappUrl, type Cafe, type StationTier } from '@gog/domain';

/** The app sells seats of this tier: the cafe takes app bookings and pledges stations of it (ADR 0016). */
export function isTierBookable(cafe: Cafe, tier: StationTier): boolean {
  return isBookable(cafe) && tier.bookableStationCount > 0;
}

export interface DirectBooking {
  message: string;
  /** A chat with the cafe; null when it gave no number. */
  whatsappUrl: string | null;
}

/** How to book at a cafe that is listed only, or null when the app takes its bookings. */
export function directBooking(cafe: Cafe): DirectBooking | null {
  if (isBookable(cafe)) {
    return null;
  }
  return cafe.whatsapp === null
    ? { message: "Not taking app bookings. Book at the cafe's counter.", whatsappUrl: null }
    : {
        message: 'Not taking app bookings. Message the cafe on WhatsApp to book.',
        whatsappUrl: whatsappUrl(cafe.whatsapp),
      };
}
