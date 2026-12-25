'use client';

import type { Uuid } from '@gog/domain';

import { SelectField } from '@/components/form/fields';

import { copy } from './copy';
import { useAreas } from './queries';

interface Props {
  /** Empty until one is chosen. */
  value: Uuid;
  /** The area the cafe has now, which stays a choice while the others load or if they do not. */
  current?: { id: Uuid; name: string };
  onChange: (areaId: Uuid, name: string) => void;
}

export function AreaField({ value, current, onChange }: Props) {
  const areas = useAreas();
  const listed = areas.data ?? [];
  const isListed = current === undefined || listed.some((area) => area.id === current.id);
  const choices = isListed ? listed : [current, ...listed];
  const options = [
    ...(value === '' ? [{ value: '', label: copy.chooseArea }] : []),
    ...choices.map(({ id, name }) => ({ value: id, label: name })),
  ];
  return (
    <SelectField
      path="areaId"
      label={copy.area}
      hint={areas.isError ? copy.areasFailed : undefined}
      value={value}
      options={options}
      onChange={(areaId) => {
        onChange(areaId, choices.find((area) => area.id === areaId)?.name ?? '');
      }}
    />
  );
}
