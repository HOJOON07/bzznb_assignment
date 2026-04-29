import type { Express } from 'express';
import request from 'supertest';

import { createApp } from '../../src/graphql/server';
import { ExchangeRate } from '../../src/modules/exchange/exchange.model';
import {
  clearCollections,
  startMemoryMongo,
  stopMemoryMongo,
} from '../setup/memory-mongo';

let app: Express;

beforeAll(async () => {
  await startMemoryMongo();
  await ExchangeRate.init();
  app = await createApp();
});

afterAll(async () => {
  await stopMemoryMongo();
});

beforeEach(async () => {
  await clearCollections();
});

async function gql(query: string): Promise<request.Response> {
  return request(app)
    .post('/graphql')
    .set('Content-Type', 'application/json')
    .send({ query });
}

const POST_USD_KRW_1342_11 = `mutation { postExchangeRate(info:{src:"usd",tgt:"krw",rate:1342.11,date:"2022-11-28"}){src tgt rate date} }`;

describe('GraphQL spec curl scenarios (integration)', () => {
  test('SPEC 1: getExchangeRate krw -> usd returns 1/1342.11', async () => {
    await gql(POST_USD_KRW_1342_11);

    const res = await gql(
      `{ getExchangeRate(src:"krw",tgt:"usd"){src tgt rate date} }`
    );

    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.getExchangeRate).toEqual({
      src: 'krw',
      tgt: 'usd',
      rate: 0.0007450954094671824,
      date: '2022-11-28',
    });
  });

  test('SPEC 2: getExchangeRate usd -> krw returns 1342.11', async () => {
    await gql(POST_USD_KRW_1342_11);

    const res = await gql(
      `{ getExchangeRate(src:"usd",tgt:"krw"){src tgt rate date} }`
    );

    expect(res.body.data.getExchangeRate).toEqual({
      src: 'usd',
      tgt: 'krw',
      rate: 1342.11,
      date: '2022-11-28',
    });
  });

  test('SPEC 3: getExchangeRate usd -> usd returns rate=1', async () => {
    await gql(POST_USD_KRW_1342_11);

    const res = await gql(
      `{ getExchangeRate(src:"usd",tgt:"usd"){src tgt rate date} }`
    );

    expect(res.body.data.getExchangeRate).toEqual({
      src: 'usd',
      tgt: 'usd',
      rate: 1,
      date: '2022-11-28',
    });
  });

  test('SPEC 4: getExchangeRate krw -> krw returns rate=1', async () => {
    await gql(POST_USD_KRW_1342_11);

    const res = await gql(
      `{ getExchangeRate(src:"krw",tgt:"krw"){src tgt rate date} }`
    );

    expect(res.body.data.getExchangeRate).toEqual({
      src: 'krw',
      tgt: 'krw',
      rate: 1,
      date: '2022-11-28',
    });
  });

  test('SPEC 5: postExchangeRate usd -> krw upserts and echoes input', async () => {
    const res = await gql(POST_USD_KRW_1342_11);

    expect(res.body.data.postExchangeRate).toEqual({
      src: 'usd',
      tgt: 'krw',
      rate: 1342.11,
      date: '2022-11-28',
    });
  });

  test('SPEC 6: postExchangeRate krw -> krw forces rate=1 in response', async () => {
    const res = await gql(
      `mutation { postExchangeRate(info:{src:"krw",tgt:"krw",rate:2.0,date:"2022-11-28"}){src tgt rate date} }`
    );

    expect(res.body.data.postExchangeRate).toEqual({
      src: 'krw',
      tgt: 'krw',
      rate: 1,
      date: '2022-11-28',
    });
  });

  test('SPEC 7: deleteExchangeRate usd -> krw removes the doc', async () => {
    await gql(POST_USD_KRW_1342_11);

    const res = await gql(
      `mutation { deleteExchangeRate(info:{src:"usd",tgt:"krw",date:"2022-11-28"}){src tgt rate date} }`
    );

    expect(res.body.data.deleteExchangeRate).toEqual({
      src: 'usd',
      tgt: 'krw',
      rate: 1342.11,
      date: '2022-11-28',
    });
  });

  test('SPEC 8: deleteExchangeRate krw -> krw responds rate=1', async () => {
    await gql(POST_USD_KRW_1342_11);

    const res = await gql(
      `mutation { deleteExchangeRate(info:{src:"krw",tgt:"krw",date:"2022-11-28"}){src tgt rate date} }`
    );

    expect(res.body.data.deleteExchangeRate).toEqual({
      src: 'krw',
      tgt: 'krw',
      rate: 1,
      date: '2022-11-28',
    });
  });
});
