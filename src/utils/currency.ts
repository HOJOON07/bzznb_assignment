export function normalizeCurrency(input: string): string {
  return String(input ?? '').trim().toLowerCase();
}
