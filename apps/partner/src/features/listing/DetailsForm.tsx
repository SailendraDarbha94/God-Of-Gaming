'use client';

import { amenityLabel, type PartnerCafe } from '@gog/domain';

import { Checkbox, TextField } from '@/components/form/fields';
import { Form } from '@/components/form/Form';
import { SaveRow } from '@/components/form/SaveRow';
import { useDraft, useForm } from '@/components/form/useForm';
import { saveErrorMessage } from '@/lib/save-error';

import { AreaField } from './AreaField';
import { copy } from './copy';
import { checkDetails, KNOWN_AMENITIES, toDetailsDraft } from './details';
import { PositionFields } from './PositionFields';
import { useSaveDetails } from './queries';

const FIELD_NAMES: Readonly<Record<string, string>> = {
  name: copy.name,
  areaId: copy.area,
  addressLine: copy.address,
  lat: copy.latitude,
  lng: copy.longitude,
  description: copy.description,
  otherAmenities: copy.otherAmenities,
  whatsapp: copy.whatsapp,
  mapsUrl: copy.mapsUrl,
};

/** The name, place and words of a listing, saved together. */
export function DetailsForm({ cafe }: { cafe: PartnerCafe }) {
  const { draft, isEdited, edit, release } = useDraft(toDetailsDraft(cafe));
  const save = useSaveDetails(cafe.id);
  const form = useForm(checkDetails(draft), {
    isPending: save.isPending,
    onValid: (details) => {
      save.mutate(details, {
        onSuccess: () => {
          release(draft);
        },
      });
    },
  });

  return (
    <Form
      issues={form.issues}
      failedAttempts={form.failedAttempts}
      nameOf={(path) => FIELD_NAMES[path] ?? copy.detailsTitle}
      onSubmit={form.submit}
    >
      <div className="grid gap-6">
        <TextField
          path="name"
          label={copy.name}
          value={draft.name}
          onChange={(name) => {
            edit({ name });
          }}
        />
        <AreaField
          value={draft.areaId}
          current={cafe.area}
          onChange={(areaId) => {
            edit({ areaId });
          }}
        />
        <TextField
          path="addressLine"
          label={copy.address}
          hint={copy.addressHint}
          value={draft.addressLine}
          onChange={(addressLine) => {
            edit({ addressLine });
          }}
        />
        <PositionFields lat={draft.lat} lng={draft.lng} onChange={edit} />
        <TextField
          path="description"
          label={copy.description}
          hint={copy.descriptionHint}
          isOptional
          rows={5}
          value={draft.description}
          onChange={(description) => {
            edit({ description });
          }}
        />
        <fieldset>
          <legend className="text-sm font-semibold">{copy.amenities}</legend>
          <div className="mt-1 grid sm:grid-cols-2">
            {KNOWN_AMENITIES.map((slug) => (
              <Checkbox
                key={slug}
                label={amenityLabel(slug)}
                isChecked={draft.amenities.includes(slug)}
                onChange={(isChecked) => {
                  edit({
                    amenities: isChecked
                      ? [...draft.amenities, slug]
                      : draft.amenities.filter((other) => other !== slug),
                  });
                }}
              />
            ))}
          </div>
        </fieldset>
        <TextField
          path="otherAmenities"
          label={copy.otherAmenities}
          hint={copy.otherAmenitiesHint}
          isOptional
          value={draft.otherAmenities}
          onChange={(otherAmenities) => {
            edit({ otherAmenities });
          }}
        />
        <TextField
          path="whatsapp"
          label={copy.whatsapp}
          hint={copy.whatsappHint}
          isOptional
          type="tel"
          value={draft.whatsapp}
          onChange={(whatsapp) => {
            edit({ whatsapp });
          }}
        />
        <TextField
          path="mapsUrl"
          label={copy.mapsUrl}
          hint={copy.mapsUrlHint}
          isOptional
          type="url"
          value={draft.mapsUrl}
          onChange={(mapsUrl) => {
            edit({ mapsUrl });
          }}
        />
      </div>
      <SaveRow
        isPending={save.isPending}
        isEdited={isEdited}
        isSaved={save.isSuccess}
        error={save.isError ? saveErrorMessage(save.error) : null}
      />
    </Form>
  );
}
