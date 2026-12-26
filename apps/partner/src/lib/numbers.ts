/** A number typed into a field; `NaN` when it is empty or not one, which the validators report. */
export function numberFrom(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? NaN : Number(trimmed);
}
