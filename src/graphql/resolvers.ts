import { ValidationError } from '../modules/exchange/exchange.errors';
import {
  deleteExchangeRate,
  getExchangeRate,
  postExchangeRate,
} from '../modules/exchange/exchange.service';
import type {
  DeleteExchangeInput,
  PostExchangeInput,
} from '../modules/exchange/exchange.types';

export const resolvers = {
  Query: {
    getExchangeRate: (
      _parent: unknown,
      args: { src: string; tgt: string }
    ) => getExchangeRate(args.src, args.tgt),
  },
  Mutation: {
    postExchangeRate: (
      _parent: unknown,
      args: { info: PostExchangeInput | null | undefined }
    ) => {
      if (!args.info) {
        throw new ValidationError('info is required');
      }
      return postExchangeRate(args.info);
    },
    deleteExchangeRate: (
      _parent: unknown,
      args: { info: DeleteExchangeInput | null | undefined }
    ) => {
      if (!args.info) {
        throw new ValidationError('info is required');
      }
      return deleteExchangeRate(args.info);
    },
  },
  ExchangeInfo: {
    __resolveReference: (reference: { src: string; tgt: string }) =>
      getExchangeRate(reference.src, reference.tgt),
  },
};
