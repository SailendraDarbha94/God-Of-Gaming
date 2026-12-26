import { describe, expect, it } from 'vitest';

import { parseLabels } from './labels';

function messages(text: string): string[] {
  const result = parseLabels(text);
  return result.ok ? [] : result.error.map((issue) => issue.message);
}

describe('parseLabels', () => {
  it('takes one label a line, and commas', () => {
    expect(parseLabels('PC-01\n\n Sofa 2 \nPS5-A, PS5-B')).toEqual({
      ok: true,
      value: ['PC-01', 'Sofa 2', 'PS5-A', 'PS5-B'],
    });
  });

  it.each([
    ['PC-01 to PC-03', ['PC-01', 'PC-02', 'PC-03']],
    ['PC-8 to 11', ['PC-8', 'PC-9', 'PC-10', 'PC-11']],
    ['PC-08 TO PC-11', ['PC-08', 'PC-09', 'PC-10', 'PC-11']],
    ['PS5-01 to PS5-02', ['PS5-01', 'PS5-02']],
    ['1 to 3', ['1', '2', '3']],
  ])('expands %s', (text, labels) => {
    expect(parseLabels(text)).toEqual({ ok: true, value: labels });
  });

  it('never makes a station of a range that is not one', () => {
    expect(messages('PC-12 to PC-01')).toEqual([
      '“PC-12 to PC-01” is not a range. Write one like PC-01 to PC-12',
    ]);
    expect(messages('PC-01 to VR-05')).toHaveLength(1);
  });

  it('says which label is wrong', () => {
    expect(messages('PC-01\nPC#2\nPC-01')).toEqual([
      '“PC#2”: Use letters, digits, spaces, dots, hyphens and underscores',
      'PC-01 is there twice',
    ]);
    expect(messages('')).toEqual(['Enter at least one label']);
  });

  it('refuses a range that is too long without building it', () => {
    expect(messages('PC-1 to PC-999999999')).toEqual(['Add at most 50 stations at a time']);
  });
});
