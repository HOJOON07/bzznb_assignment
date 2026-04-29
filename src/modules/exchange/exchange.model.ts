import { Schema, model, type InferSchemaType } from 'mongoose';

import { isValidRate } from '../../utils/rate';

const ExchangeRateSchema = new Schema(
  {
    src: { type: String, required: true, lowercase: true, trim: true },
    tgt: { type: String, required: true, lowercase: true, trim: true },
    rate: {
      type: Number,
      required: true,
      validate: {
        validator: isValidRate,
        message: 'rate must be a finite number greater than 0',
      },
    },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
  },
  {
    timestamps: true,
    collection: 'exchange_rates',
    versionKey: false,
  }
);

ExchangeRateSchema.index({ src: 1, tgt: 1, date: 1 }, { unique: true });

ExchangeRateSchema.pre('save', function () {
  if (this.src === this.tgt) {
    throw new Error('refusing to save same-currency document (src === tgt)');
  }
});

ExchangeRateSchema.pre('findOneAndUpdate', function () {
  const filter = this.getQuery() as { src?: string; tgt?: string };
  if (filter.src && filter.tgt && filter.src === filter.tgt) {
    throw new Error('refusing to upsert same-currency document (src === tgt)');
  }
});

export type ExchangeRateDoc = InferSchemaType<typeof ExchangeRateSchema>;

export const ExchangeRate = model('ExchangeRate', ExchangeRateSchema);
