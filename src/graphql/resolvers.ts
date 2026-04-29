import { GraphQLError } from 'graphql';

const NOT_IMPLEMENTED = (name: string) =>
  new GraphQLError(`${name} not implemented yet`, {
    extensions: { code: 'NOT_IMPLEMENTED' },
  });

export const resolvers = {
  Query: {
    getExchangeRate: () => {
      throw NOT_IMPLEMENTED('getExchangeRate');
    },
  },
  Mutation: {
    postExchangeRate: () => {
      throw NOT_IMPLEMENTED('postExchangeRate');
    },
    deleteExchangeRate: () => {
      throw NOT_IMPLEMENTED('deleteExchangeRate');
    },
  },
  ExchangeInfo: {
    __resolveReference: () => {
      throw NOT_IMPLEMENTED('ExchangeInfo.__resolveReference');
    },
  },
};
