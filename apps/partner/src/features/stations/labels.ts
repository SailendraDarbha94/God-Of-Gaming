import {
  err,
  LISTING_RULES,
  validateStationLabels,
  type FieldIssue,
  type Result,
} from '@gog/domain';

const RANGE = /^(.*?)(\d+)\s+to\s+(.*?)(\d+)$/i;

/** One more than fit in a call is enough for the validator to refuse a range that is too long. */
const MOST = LISTING_RULES.stationsPerCall + 1;

/** `PC-01 to PC-12` as twelve labels, padded like the first; null when the two ends do not belong. */
function expandRange([, prefix = '', first = '', lastPrefix = '', last = '']: string[]):
  string[] | null {
  const [from, to] = [Number(first), Number(last)];
  if ((lastPrefix !== '' && lastPrefix !== prefix) || to < from) {
    return null;
  }
  return Array.from({ length: Math.min(to - from + 1, MOST) }, (_, step) => {
    return prefix + String(from + step).padStart(first.length, '0');
  });
}

/**
 * The labels typed into "Add stations", one on a line or a range such as `PC-01 to PC-12`, against the
 * listing rules. Every issue is on the one field, and names the label it is about.
 */
export function parseLabels(text: string): Result<string[], FieldIssue[]> {
  const labels: string[] = [];
  const issues: FieldIssue[] = [];
  for (const line of text.split(/[\n,]/).map((part) => part.trim())) {
    const range = RANGE.exec(line);
    const expanded = range === null ? [line] : expandRange(range);
    if (expanded === null) {
      const message = `“${line}” is not a range. Write one like PC-01 to PC-12`;
      issues.push({ path: 'labels', code: 'invalid_format', message });
    } else if (line !== '') {
      labels.push(...expanded);
    }
  }
  if (issues.length > 0) {
    return err(issues);
  }
  const result = validateStationLabels(labels);
  return result.ok
    ? result
    : err(
        result.error.map((issue) => {
          const label = labels[Number(issue.path)];
          const about = issue.path === '' || issue.code === 'duplicate' ? '' : `“${label}”: `;
          return { ...issue, path: 'labels', message: `${about}${issue.message}` };
        }),
      );
}
