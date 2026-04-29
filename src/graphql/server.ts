import { ApolloServer } from '@apollo/server';
import { expressMiddleware } from '@as-integrations/express4';
import { buildSubgraphSchema } from '@apollo/subgraph';
import bodyParser from 'body-parser';
import cors from 'cors';
import express, { type Express } from 'express';

import { resolvers } from './resolvers';
import { typeDefs } from './schema';

export async function createApp(): Promise<Express> {
  const schema = buildSubgraphSchema({ typeDefs, resolvers });

  const apollo = new ApolloServer({ schema });
  await apollo.start();

  const app = express();
  app.use(
    '/graphql',
    cors(),
    bodyParser.json(),
    expressMiddleware(apollo)
  );

  return app;
}
