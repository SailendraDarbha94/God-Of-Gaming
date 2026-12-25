import { describe, expect, it } from 'vitest';

import { coordinatesFromMapsUrl } from './coordinates';

const BTM = { lat: 12.9166, lng: 77.6101 };

describe('coordinatesFromMapsUrl', () => {
  it.each([
    ['a dropped pin, as Google Maps copies it', '12.9166, 77.6101'],
    ['a pair in brackets', '(12.9166,77.6101)'],
    ['a search link', 'https://maps.google.com/?q=12.9166,77.6101'],
    ['an encoded search link', 'https://www.google.com/maps/search/?api=1&query=12.9166%2C77.6101'],
    ['a map view', 'https://www.google.com/maps/@12.9166,77.6101,17z'],
    [
      'the pin of a place, not the middle of the map it was on',
      'https://www.google.com/maps/place/Level+Up/@12.91,77.60,15z/data=!4m6!3m5!8m2!3d12.9166!4d77.6101',
    ],
  ])('reads %s', (_name, text) => {
    expect(coordinatesFromMapsUrl(text)).toEqual(BTM);
  });

  it.each([
    ['a short link, which holds none', 'https://maps.app.goo.gl/AbCdEf123456'],
    ['a place by name', 'https://www.google.com/maps?q=Level+Up+Lounge'],
    ['numbers that are no position', '129.166, 776.101'],
    ['a phone number', '98765 43210'],
    ['nothing', '  '],
  ])('finds nothing in %s', (_name, text) => {
    expect(coordinatesFromMapsUrl(text)).toBeNull();
  });
});
