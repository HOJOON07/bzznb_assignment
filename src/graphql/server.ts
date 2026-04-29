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

  const apollo = new ApolloServer({
    schema,
    formatError: (formattedError) => {
      const { extensions, ...rest } = formattedError;
      if (!extensions) return rest;
      const { stacktrace: _drop, ...safeExtensions } = extensions as Record<
        string,
        unknown
      >;
      return { ...rest, extensions: safeExtensions };
    },
  });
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
