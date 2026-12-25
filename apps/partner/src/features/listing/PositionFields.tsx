'use client';

import { mapsUrlFor } from '@gog/domain';
import { useId, useState } from 'react';

import { TextField } from '@/components/form/fields';
import { numberFrom } from '@/lib/numbers';

import { coordinatesFromMapsUrl, type Coordinates } from './coordinates';
import { accuracyMessage, copy } from './copy';

/** About 10 cm, finer than any phone's reading. */
const DECIMALS = 6;
const LOCATE: PositionOptions = { enableHighAccuracy: true, timeout: 20_000, maximumAge: 0 };

interface Props {
  lat: string;
  lng: string;
  onChange: (position: { lat: string; lng: string }) => void;
}

function toText({ lat, lng }: Coordinates): { lat: string; lng: string } {
  const text = (degrees: number) => String(Number(degrees.toFixed(DECIMALS)));
  return { lat: text(lat), lng: text(lng) };
}

/**
 * A cafe's position, three ways: from this device for someone standing there, from a Google Maps link
 * or a copied pair, or typed. Each way fills the same two fields, with a link to check them on the map.
 */
export function PositionFields({ lat, lng, onChange }: Props) {
  const pasteId = useId();
  const [pasted, setPasted] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState<string | null>(null);

  const position = { lat: numberFrom(lat), lng: numberFrom(lng) };
  const isOnMap = Number.isFinite(position.lat) && Number.isFinite(position.lng);
  const isUnread = pasted.trim() !== '' && coordinatesFromMapsUrl(pasted) === null;

  const locate = () => {
    if (isLocating) {
      return;
    }
    setIsLocating(true);
    setLocationMessage(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setIsLocating(false);
        setLocationMessage(accuracyMessage(coords.accuracy));
        onChange(toText({ lat: coords.latitude, lng: coords.longitude }));
      },
      (error) => {
        setIsLocating(false);
        setLocationMessage(
          error.code === error.PERMISSION_DENIED ? copy.locationDenied : copy.locationFailed,
        );
      },
      LOCATE,
    );
  };

  return (
    <fieldset className="border-border grid gap-4 rounded-md border p-4">
      <legend className="px-1 text-sm font-semibold">{copy.position}</legend>
      <p className="text-muted text-sm">{copy.positionHint}</p>
      <div>
        <button
          type="button"
          aria-disabled={isLocating}
          onClick={locate}
          className="btn btn-secondary aria-disabled:opacity-60"
        >
          {isLocating ? copy.locating : copy.useMyLocation}
        </button>
        <p role="status" className="text-muted mt-2 text-sm empty:hidden">
          {locationMessage}
        </p>
      </div>
      <div>
        <label htmlFor={pasteId} className="block text-sm font-semibold">
          {copy.pasteLabel}
        </label>
        <p id={`${pasteId}-hint`} className="text-muted mt-1 text-sm">
          {copy.pasteHint}
        </p>
        <input
          id={pasteId}
          type="text"
          autoComplete="off"
          value={pasted}
          aria-describedby={`${pasteId}-hint ${pasteId}-result`}
          onChange={(event) => {
            const text = event.target.value;
            setPasted(text);
            const found = coordinatesFromMapsUrl(text);
            if (found !== null) {
              setLocationMessage(null);
              onChange(toText(found));
            }
          }}
          className="field mt-2"
        />
        <p id={`${pasteId}-result`} role="status" className="text-danger mt-2 text-sm empty:hidden">
          {isUnread ? copy.pasteFailed : null}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          path="lat"
          label={copy.latitude}
          inputMode="decimal"
          value={lat}
          onChange={(value) => {
            onChange({ lat: value, lng });
          }}
        />
        <TextField
          path="lng"
          label={copy.longitude}
          inputMode="decimal"
          value={lng}
          onChange={(value) => {
            onChange({ lat, lng: value });
          }}
        />
      </div>
      {isOnMap ? (
        <a
          href={mapsUrlFor({ mapsUrl: null, ...position })}
          target="_blank"
          rel="noreferrer"
          className="text-link justify-self-start text-sm"
        >
          {copy.checkOnMap}
        </a>
      ) : null}
    </fieldset>
  );
}
