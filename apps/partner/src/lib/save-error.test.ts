import { DataError } from '@gog/data/partner';
import { PartnerError } from '@gog/domain';
import { describe, expect, it } from 'vitest';

import { saveErrorMessage } from './save-error';

describe('saveErrorMessage', () => {
  it.each([
    [new DataError('transport', 'fetch failed'), 'No connection. Nothing was saved.'],
    [new PartnerError('forbidden'), "Your role can't do this. Ask an owner."],
    [new PartnerError('last_owner'), 'Add another owner first.'],
  ])('says why: %s', (error, message) => {
    expect(saveErrorMessage(error)).toBe(message);
  });

  it("lets a screen say what a refusal means there, but not what it can't know", () => {
    const refusals = { conflict: 'Another tier here has this name.' };
    expect(saveErrorMessage(new PartnerError('conflict'), refusals)).toBe(refusals.conflict);
    expect(saveErrorMessage(new PartnerError('forbidden'), refusals)).toContain('Ask an owner');
  });

  it('owns up to anything it does not recognise', () => {
    for (const error of [new PartnerError('unknown'), new PartnerError('conflict'), new Error()]) {
      expect(saveErrorMessage(error)).toContain('Nothing was saved');
    }
  });
});
