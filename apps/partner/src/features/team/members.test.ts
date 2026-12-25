import { describe, expect, it } from 'vitest';

import { canManage } from './members';

describe('canManage', () => {
  it.each([
    ['staff', false, 'owner', true],
    ['owner', true, 'owner', true],
    ['owner', false, 'owner', false],
    ['owner', false, 'operator', true],
    ['staff', false, 'operator', true],
    ['staff', false, 'staff', false],
  ] as const)('a member who is %s (self: %s), seen by %s: %s', (role, isSelf, viewer, expected) => {
    expect(canManage({ role, isSelf }, viewer)).toBe(expected);
  });
});
