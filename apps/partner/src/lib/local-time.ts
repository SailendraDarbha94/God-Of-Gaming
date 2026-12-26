import { formatHHMM, instantToIst, istToInstant, parseHHMM, type IsoInstant } from '@gog/domain';

const LOCAL = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/;

/**
 * What a `datetime-local` field holds, read as the time in Bengaluru wherever the device thinks it is;
 * an empty text while the field has no whole date and time.
 */
export function fromLocalInput(text: string): IsoInstant {
  const [, day, time] = LOCAL.exec(text) ?? [];
  return day === undefined || time === undefined ? '' : istToInstant(day, parseHHMM(time));
}

/** The same field's value for an instant, to the minute. */
export function toLocalInput(instant: IsoInstant): string {
  const { day, minutesFromMidnight } = instantToIst(instant);
  return `${day}T${formatHHMM(minutesFromMidnight)}`;
}

/** The next time on the hour or half hour, when most things at a counter start. */
export function nextHalfHour(now: IsoInstant): IsoInstant {
  const { day, minutesFromMidnight } = instantToIst(now);
  return istToInstant(day, (Math.floor(minutesFromMidnight / 30) + 1) * 30);
}
