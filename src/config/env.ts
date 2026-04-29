import 'dotenv/config';

export const env = {
  port: Number(process.env.PORT ?? 5110),
  mongoUri: process.env.MONGO_URI ?? 'mongodb://localhost:27017/exchange',
  hubCurrency: (process.env.HUB_CURRENCY ?? 'krw').toLowerCase(),
};
