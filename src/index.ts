import { env } from './config/env';
import { connectMongo } from './db/mongo';
import { createApp } from './graphql/server';
import { ExchangeRate } from './modules/exchange/exchange.model';

async function bootstrap(): Promise<void> {
  await connectMongo();
  await ExchangeRate.init();

  const app = await createApp();

  app.listen(env.port, () => {
    console.log(`🚀 GraphQL ready at http://localhost:${env.port}/graphql`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
