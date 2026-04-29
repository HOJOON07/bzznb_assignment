import { env } from '../../config/env';
import { normalizeCurrency } from '../../utils/currency';
import { todayUTC, isValidDateString } from '../../utils/date';
import {
  isValidRate,
  nearlyEqual,
  normalizeStoredRate,
} from '../../utils/rate';

import {
  CrossRateNotSupportedError,
  ValidationError,
} from './exchange.errors';
import { ExchangeRate } from './exchange.model';
import {
  isCurrency,
  SUPPORTED_CURRENCIES,
  type Currency,
  type DeleteExchangeInput,
  type ExchangeInfoDTO,
  type PostExchangeInput,
} from './exchange.types';

const HUB: Currency = env.hubCurrency as Currency;

interface CanonicalPair {
  src: Currency;
  tgt: Currency;
  inverted: boolean;
}

function assertCurrencyPair(src: string, tgt: string): {
  src: Currency;
  tgt: Currency;
} {
  const normalizedSrc = normalizeCurrency(src);
  const normalizedTgt = normalizeCurrency(tgt);

  if (!isCurrency(normalizedSrc) || !isCurrency(normalizedTgt)) {
    throw new ValidationError(
      `Unsupported currency. Allowed: ${SUPPORTED_CURRENCIES.join(', ')}`
    );
  }

  return { src: normalizedSrc, tgt: normalizedTgt };
}

function canonicalPair(src: Currency, tgt: Currency): CanonicalPair {
  if (src === tgt) {
    throw new ValidationError('canonicalPair requires src !== tgt');
  }
  if (tgt === HUB) {
    return { src, tgt, inverted: false };
  }
  if (src === HUB) {
    return { src: tgt, tgt: src, inverted: true };
  }
  throw new CrossRateNotSupportedError(HUB);
}

function toResponse(
  storedRate: number,
  storedDate: string,
  pair: CanonicalPair,
  requestedSrc: Currency,
  requestedTgt: Currency
): ExchangeInfoDTO {
  const rate = pair.inverted ? 1 / storedRate : storedRate;
  return {
    src: requestedSrc,
    tgt: requestedTgt,
    rate,
    date: storedDate,
  };
}

async function tryIdentity(
  src: Currency,
  tgt: Currency
): Promise<ExchangeInfoDTO | null> {
  if (src !== tgt) return null;
  const latest = await ExchangeRate.findOne({
    $or: [{ src }, { tgt: src }],
  })
    .sort({ date: -1 })
    .lean();
  return {
    src,
    tgt,
    rate: 1,
    date: latest?.date ?? todayUTC(),
  };
}

async function tryDirectMatch(
  src: Currency,
  tgt: Currency
): Promise<ExchangeInfoDTO | null> {
  const doc = await ExchangeRate.findOne({ src, tgt })
    .sort({ date: -1 })
    .lean();
  if (!doc) return null;
  return { src, tgt, rate: doc.rate, date: doc.date };
}

async function tryInverseMatch(
  src: Currency,
  tgt: Currency
): Promise<ExchangeInfoDTO | null> {
  const doc = await ExchangeRate.findOne({ src: tgt, tgt: src })
    .sort({ date: -1 })
    .lean();
  if (!doc) return null;
  return { src, tgt, rate: 1 / doc.rate, date: doc.date };
}

export async function getExchangeRate(
  srcRaw: string,
  tgtRaw: string
): Promise<ExchangeInfoDTO | null> {
  const { src, tgt } = assertCurrencyPair(srcRaw, tgtRaw);

  return (
    (await tryIdentity(src, tgt)) ??
    (await tryDirectMatch(src, tgt)) ??
    (await tryInverseMatch(src, tgt)) ??
    null
  );
}

export async function postExchangeRate(
  input: PostExchangeInput
): Promise<ExchangeInfoDTO> {
  if (!isValidRate(input.rate)) {
    throw new ValidationError('rate must be a finite number greater than 0');
  }

  const { src, tgt } = assertCurrencyPair(input.src, input.tgt);

  const date = input.date ?? todayUTC();
  if (!isValidDateString(date)) {
    throw new ValidationError(`Invalid date: ${date}. Expected valid YYYY-MM-DD.`);
  }

  if (src === tgt) {
    return { src, tgt, rate: 1, date };
  }

  const pair = canonicalPair(src, tgt);
  const canonicalRate = pair.inverted ? 1 / input.rate : input.rate;

  const existing = await ExchangeRate.findOne({
    src: pair.src,
    tgt: pair.tgt,
    date,
  }).lean();

  if (existing && nearlyEqual(existing.rate, canonicalRate)) {
    return toResponse(existing.rate, existing.date, pair, src, tgt);
  }

  const storedRate = normalizeStoredRate(canonicalRate);

  const doc = await ExchangeRate.findOneAndUpdate(
    { src: pair.src, tgt: pair.tgt, date },
    {
      $set: {
        src: pair.src,
        tgt: pair.tgt,
        rate: storedRate,
        date,
      },
    },
    { upsert: true, new: true, runValidators: true, lean: true }
  );

  if (!doc) {
    throw new Error('upsert returned no document');
  }

  return toResponse(doc.rate, doc.date, pair, src, tgt);
}

export async function deleteExchangeRate(
  input: DeleteExchangeInput
): Promise<ExchangeInfoDTO | null> {
  const { src, tgt } = assertCurrencyPair(input.src, input.tgt);

  if (!isValidDateString(input.date)) {
    throw new ValidationError(
      `Invalid date: ${input.date}. Expected valid YYYY-MM-DD.`
    );
  }

  const date = input.date;

  if (src === tgt) {
    return { src, tgt, rate: 1, date };
  }

  const pair = canonicalPair(src, tgt);

  const deleted = await ExchangeRate.findOneAndDelete({
    src: pair.src,
    tgt: pair.tgt,
    date,
  }).lean();

  if (!deleted) return null;

  return toResponse(deleted.rate, deleted.date, pair, src, tgt);
}
