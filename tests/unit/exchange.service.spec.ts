import { ExchangeRate } from '../../src/modules/exchange/exchange.model';
import {
  deleteExchangeRate,
  getExchangeRate,
  postExchangeRate,
} from '../../src/modules/exchange/exchange.service';
import {
  clearCollections,
  startMemoryMongo,
  stopMemoryMongo,
} from '../setup/memory-mongo';

beforeAll(async () => {
  await startMemoryMongo();
  await ExchangeRate.init();
});

afterAll(async () => {
  await stopMemoryMongo();
});

beforeEach(async () => {
  await clearCollections();
});

describe('getExchangeRate', () => {
  test('same currency returns rate=1 with today fallback when DB empty', async () => {
    const result = await getExchangeRate('usd', 'usd');
    expect(result).not.toBeNull();
    expect(result!.rate).toBe(1);
    expect(result!.src).toBe('usd');
    expect(result!.tgt).toBe('usd');
    expect(result!.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('same currency reuses latest stored date when available', async () => {
    await postExchangeRate({
      src: 'usd',
      tgt: 'krw',
      rate: 1342.11,
      date: '2022-11-28',
    });

    const result = await getExchangeRate('krw', 'krw');
    expect(result).toEqual({
      src: 'krw',
      tgt: 'krw',
      rate: 1,
      date: '2022-11-28',
    });
  });

  test('direct match returns DB rate as-is', async () => {
    await postExchangeRate({
      src: 'usd',
      tgt: 'krw',
      rate: 1342.11,
      date: '2022-11-28',
    });

    const result = await getExchangeRate('usd', 'krw');
    expect(result).toEqual({
      src: 'usd',
      tgt: 'krw',
      rate: 1342.11,
      date: '2022-11-28',
    });
  });

  test('inverse match returns 1/rate exactly per spec', async () => {
    await postExchangeRate({
      src: 'usd',
      tgt: 'krw',
      rate: 1342.11,
      date: '2022-11-28',
    });

    const result = await getExchangeRate('krw', 'usd');
    expect(result).toEqual({
      src: 'krw',
      tgt: 'usd',
      rate: 1 / 1342.11,
      date: '2022-11-28',
    });
    expect(result!.rate).toBe(0.0007450954094671824);
  });

  test('latest date wins when multiple records exist', async () => {
    await postExchangeRate({ src: 'usd', tgt: 'krw', rate: 1300, date: '2022-11-25' });
    await postExchangeRate({ src: 'usd', tgt: 'krw', rate: 1342.11, date: '2022-11-28' });
    await postExchangeRate({ src: 'usd', tgt: 'krw', rate: 1280, date: '2022-11-20' });

    const result = await getExchangeRate('usd', 'krw');
    expect(result!.date).toBe('2022-11-28');
    expect(result!.rate).toBe(1342.11);
  });

  test('returns null when no data and not same-currency', async () => {
    const result = await getExchangeRate('usd', 'krw');
    expect(result).toBeNull();
  });

  test('normalizes uppercase and whitespace input', async () => {
    await postExchangeRate({ src: 'USD', tgt: 'KRW', rate: 1342.11, date: '2022-11-28' });

    const result = await getExchangeRate('Usd', '  krw  ');
    expect(result).toEqual({
      src: 'usd',
      tgt: 'krw',
      rate: 1342.11,
      date: '2022-11-28',
    });
  });
});

describe('postExchangeRate', () => {
  test('same-currency input returns rate=1 without writing to DB', async () => {
    const result = await postExchangeRate({
      src: 'krw',
      tgt: 'krw',
      rate: 2.0,
      date: '2022-11-28',
    });

    expect(result).toEqual({
      src: 'krw',
      tgt: 'krw',
      rate: 1,
      date: '2022-11-28',
    });

    const count = await ExchangeRate.countDocuments();
    expect(count).toBe(0);
  });

  test('reverse-direction input is canonicalized (DB stores foreign->hub)', async () => {
    await postExchangeRate({
      src: 'krw',
      tgt: 'usd',
      rate: 1 / 1342.11,
      date: '2022-11-28',
    });

    const docs = await ExchangeRate.find().lean();
    expect(docs).toHaveLength(1);
    expect(docs[0].src).toBe('usd');
    expect(docs[0].tgt).toBe('krw');
    expect(docs[0].rate).toBeCloseTo(1342.11, 5);
  });

  test('upsert: same key overwrites instead of inserting new', async () => {
    await postExchangeRate({ src: 'usd', tgt: 'krw', rate: 1300, date: '2022-11-28' });
    await postExchangeRate({ src: 'usd', tgt: 'krw', rate: 1400, date: '2022-11-28' });

    const docs = await ExchangeRate.find().lean();
    expect(docs).toHaveLength(1);
    expect(docs[0].rate).toBe(1400);
  });

  test('nearlyEqual prevents round-off pollution from inverse re-registration', async () => {
    await postExchangeRate({
      src: 'usd',
      tgt: 'krw',
      rate: 1342.11,
      date: '2022-11-28',
    });

    await postExchangeRate({
      src: 'krw',
      tgt: 'usd',
      rate: 1 / 1342.11,
      date: '2022-11-28',
    });

    const doc = await ExchangeRate.findOne({ src: 'usd', tgt: 'krw' }).lean();
    expect(doc!.rate).toBe(1342.11);
  });

  test('cross-pair (no hub currency) is rejected', async () => {
    await expect(
      postExchangeRate({ src: 'usd', tgt: 'eur', rate: 1.06, date: '2022-11-28' })
    ).rejects.toThrow();
  });

  test('rate <= 0 is rejected', async () => {
    await expect(
      postExchangeRate({ src: 'usd', tgt: 'krw', rate: 0, date: '2022-11-28' })
    ).rejects.toThrow();
    await expect(
      postExchangeRate({ src: 'usd', tgt: 'krw', rate: -1, date: '2022-11-28' })
    ).rejects.toThrow();
  });

  test('invalid date is rejected (regex + rollover detection)', async () => {
    await expect(
      postExchangeRate({ src: 'usd', tgt: 'krw', rate: 1, date: '2022-99-99' })
    ).rejects.toThrow();
    await expect(
      postExchangeRate({ src: 'usd', tgt: 'krw', rate: 1, date: '2022-02-30' })
    ).rejects.toThrow();
  });

  test('missing date defaults to today (UTC)', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const result = await postExchangeRate({
      src: 'usd',
      tgt: 'krw',
      rate: 1342.11,
    });
    expect(result.date).toBe(today);
  });
});

describe('deleteExchangeRate', () => {
  test('same-currency delete returns rate=1 without touching DB', async () => {
    await postExchangeRate({ src: 'usd', tgt: 'krw', rate: 1342.11, date: '2022-11-28' });

    const result = await deleteExchangeRate({
      src: 'krw',
      tgt: 'krw',
      date: '2022-11-28',
    });

    expect(result).toEqual({
      src: 'krw',
      tgt: 'krw',
      rate: 1,
      date: '2022-11-28',
    });
    const count = await ExchangeRate.countDocuments();
    expect(count).toBe(1);
  });

  test('direct delete removes the doc and echoes its rate', async () => {
    await postExchangeRate({ src: 'usd', tgt: 'krw', rate: 1342.11, date: '2022-11-28' });

    const result = await deleteExchangeRate({
      src: 'usd',
      tgt: 'krw',
      date: '2022-11-28',
    });

    expect(result).toEqual({
      src: 'usd',
      tgt: 'krw',
      rate: 1342.11,
      date: '2022-11-28',
    });
    const count = await ExchangeRate.countDocuments();
    expect(count).toBe(0);
  });

  test('reverse-direction delete removes canonical doc and returns 1/rate', async () => {
    await postExchangeRate({ src: 'usd', tgt: 'krw', rate: 1342.11, date: '2022-11-28' });

    const result = await deleteExchangeRate({
      src: 'krw',
      tgt: 'usd',
      date: '2022-11-28',
    });

    expect(result).toEqual({
      src: 'krw',
      tgt: 'usd',
      rate: 1 / 1342.11,
      date: '2022-11-28',
    });
    const count = await ExchangeRate.countDocuments();
    expect(count).toBe(0);
  });

  test('returns null when nothing to delete', async () => {
    const result = await deleteExchangeRate({
      src: 'usd',
      tgt: 'krw',
      date: '2099-01-01',
    });
    expect(result).toBeNull();
  });
});
