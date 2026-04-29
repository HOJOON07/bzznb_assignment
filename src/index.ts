import { env } from './config/env';
import { createApp } from './graphql/server';

async function bootstrap(): Promise<void> {
  const app = await createApp();

  app.listen(env.port, () => {
    console.log(`🚀 GraphQL ready at http://localhost:${env.port}/graphql`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
