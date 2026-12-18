/** Money is always a whole number of lakhs. 100 lakh = 1 crore. */
export const LAKH_PER_CRORE = 100;

export function isMoney(n: unknown): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
}

/** 1425 -> "₹14.25 Cr". Integer arithmetic only, so no float rounding. */
export function formatCr(lakhs: number): string {
  return `₹${croreDigits(lakhs)} Cr`;
}

export function croreDigits(lakhs: number): string {
  if (!Number.isSafeInteger(lakhs)) throw new Error(`Money must be whole lakhs, got ${lakhs}`);
  const sign = lakhs < 0 ? '-' : '';
  const abs = Math.abs(lakhs);
  const whole = Math.trunc(abs / LAKH_PER_CRORE);
  const rest = abs % LAKH_PER_CRORE;
  return `${sign}${whole}.${String(rest).padStart(2, '0')}`;
}

export interface IncrementBand { below: number | null; step: number }

/** Step to add to a standing bid of `current`. Bands are read in order. */
export function incrementFor(current: number, table: IncrementBand[]): number {
  for (const band of table) if (band.below === null || current < band.below) return band.step;
  throw new Error('Increment table needs a final open-ended band');
}

export function nextBidAmount(current: number | null, base: number, table: IncrementBand[]): number {
  return current === null ? base : current + incrementFor(current, table);
}
