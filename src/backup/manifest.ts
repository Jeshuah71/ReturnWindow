import { z } from 'zod';
import { purchaseStates, toDraft, validatePurchase } from '../domain/purchases';
import { maxReceiptBytes, maxReceiptsPerPurchase, receiptTypes } from '../receipts/files';

const id = z.string().regex(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
const text = z.string().min(1).refine(value => value.trim() === value);
const optionalText = text.optional();
const purchase = z.strictObject({
  id, name: text, purchaseDate: text, retailer: optionalText, deliveryDate: optionalText,
  notes: optionalText, status: z.enum(purchaseStates), returnStart: z.enum(['purchase', 'delivery']),
  returnDays: z.number().int().min(0).max(3650).optional(), returnDeadline: optionalText,
  warranty: z.strictObject({ months: z.number().int().min(1).max(600).optional(), end: optionalText })
    .refine(value => !!(value.months || value.end)).optional(),
  price: z.strictObject({ currency: z.string().length(3), minorUnits: z.string().regex(/^(0|[1-9]\d*)$/) }).optional(),
}).refine(value => !!validatePurchase(toDraft(value.purchaseDate, value), value.purchaseDate).fields);

const receipt = z.strictObject({
  id, purchaseId: id, name: z.string().min(1), type: z.enum(receiptTypes),
  size: z.number().int().min(1).max(maxReceiptBytes), sha256: z.string().regex(/^[a-f0-9]{64}$/),
});

const schema = z.strictObject({
  format: z.literal('returnwindow'), version: z.literal(1), purchases: z.array(purchase), receipts: z.array(receipt),
});

export function validateManifest(input: unknown) {
  if (typeof input !== 'object' || input === null || !('format' in input) || input.format !== 'returnwindow'
      || !('version' in input) || input.version !== 1) {
    throw new Error('This backup format or version is unsupported.');
  }
  const result = schema.safeParse(input);
  if (!result.success) throw new Error('The backup manifest contains invalid purchase or receipt fields.');
  const { purchases, receipts } = result.data;
  const owners = new Map(purchases.map(value => [value.id, 0]));
  if (owners.size !== purchases.length || new Set(receipts.map(value => value.id)).size !== receipts.length) {
    throw new Error('The backup contains duplicate purchase or receipt IDs.');
  }
  for (const value of receipts) {
    const count = owners.get(value.purchaseId);
    if (count === undefined) throw new Error('A backup receipt refers to a missing purchase.');
    if (count >= maxReceiptsPerPurchase) throw new Error('A backup purchase exceeds the five-receipt limit.');
    owners.set(value.purchaseId, count + 1);
  }
  return result.data;
}
