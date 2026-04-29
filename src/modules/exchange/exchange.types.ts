export const SUPPORTED_CURRENCIES = ['krw', 'usd'] as const;

export type Currency = (typeof SUPPORTED_CURRENCIES)[number];

export function isCurrency(value: string): value is Currency {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(value);
}

export interface ExchangeInfoDTO {
  src: string;
  tgt: string;
  rate: number;
  date: string;
}

export interface PostExchangeInput {
  src: string;
  tgt: string;
  rate: number;
  date?: string | null;
}

export interface DeleteExchangeInput {
  src: string;
  tgt: string;
  date: string;
}
