const RATE_SIGNIFICANT_DIGITS = 12;

export function isValidRate(rate: unknown): rate is number {
  return typeof rate === 'number' && Number.isFinite(rate) && rate > 0;
}

export function normalizeStoredRate(rate: number): number {
  return Number(rate.toPrecision(RATE_SIGNIFICANT_DIGITS));
}

export function nearlyEqual(a: number, b: number, epsilon = 1e-12): boolean {
  return Math.abs(a - b) <= epsilon * Math.max(1, Math.abs(a), Math.abs(b));
}
