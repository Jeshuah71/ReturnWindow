import { z } from 'zod';
import { addDays, addMonths, daysUntil, isCalendarDate } from './dates';
import { currencyPrecision } from './currencies';

export const purchaseStates = ['open', 'returned', 'kept'] as const;
export const returnStates = ['Not set', 'Open', 'Due soon', 'Last day', 'Expired'] as const;
export const warrantyStates = ['Not set', 'Active', 'Expiring soon', 'Expired'] as const;

const optionalDate = z.string().refine(value => value === '' || isCalendarDate(value), 'Enter a valid date.');
const wholeNumber = (min: number, max: number) => z.string().trim()
  .refine(value => value === '' || (/^\d+$/.test(value) && Number(value) >= min && Number(value) <= max),
    `Enter a whole number from ${min} to ${max}.`)
  .transform(value => value === '' ? undefined : Number(value));

const draftSchema = z.object({
  name: z.string().trim().min(1, 'Enter an item name.'),
  purchaseDate: z.string().refine(isCalendarDate, 'Enter a valid purchase date.'),
  retailer: z.string().trim(),
  deliveryDate: optionalDate,
  notes: z.string().trim(),
  status: z.enum(purchaseStates),
  returnStart: z.enum(['purchase', 'delivery']),
  returnDays: wholeNumber(0, 3650),
  returnDeadline: optionalDate,
  warrantyMonths: wholeNumber(1, 600),
  warrantyEnd: optionalDate,
  priceAmount: z.string().trim(),
  currency: z.string(),
});

export type PurchaseDraft = z.input<typeof draftSchema>;
export type PurchaseFields = {
  name: string;
  purchaseDate: string;
  retailer?: string;
  deliveryDate?: string;
  notes?: string;
  status: PurchaseDraft['status'];
  returnStart: PurchaseDraft['returnStart'];
  returnDays?: number;
  returnDeadline?: string;
  warranty?: { months?: number; end?: string };
  price?: { currency: string; minorUnits: string };
};
export type Purchase = PurchaseFields & { id: string };
export type FieldErrors = Partial<Record<keyof PurchaseDraft, string>>;

export const decimalSeparator = new Intl.NumberFormat().formatToParts(1.1)
  .find(part => part.type === 'decimal')?.value ?? '.';

function parsePrice(amount: string, digits: number): string | undefined {
  const [whole, fraction = '', extra] = amount.split(decimalSeparator);
  if (!/^\d+$/.test(whole) || !/^\d*$/.test(fraction) || extra !== undefined
    || fraction.length > digits || (amount.includes(decimalSeparator) && !fraction)) return undefined;
  return BigInt(whole + fraction.padEnd(digits, '0')).toString();
}

function priceParts(price: NonNullable<Purchase['price']>): [string, string] {
  const digits = currencyPrecision.get(price.currency) ?? 0;
  if (!digits) return [price.minorUnits, ''];
  const padded = price.minorUnits.padStart(digits + 1, '0');
  return [padded.slice(0, -digits), padded.slice(-digits)];
}

export function formatPrice(price: NonNullable<Purchase['price']>): string {
  const [whole, fraction] = priceParts(price);
  const formatter = new Intl.NumberFormat(undefined, {
    style: 'currency', currency: price.currency, currencyDisplay: 'code',
    minimumFractionDigits: fraction.length, maximumFractionDigits: fraction.length,
  });
  const digitFormatter = new Intl.NumberFormat(undefined, { useGrouping: false });
  return formatter.formatToParts(BigInt(whole)).map(part =>
    part.type === 'fraction' ? [...fraction].map(digit => digitFormatter.format(Number(digit))).join('') : part.value,
  ).join('');
}

export function toDraft(today: string, purchase?: Purchase): PurchaseDraft {
  const price = purchase?.price;
  const [whole, fraction] = price ? priceParts(price) : ['', ''];
  return {
    name: purchase?.name ?? '', purchaseDate: purchase?.purchaseDate ?? today,
    retailer: purchase?.retailer ?? '', deliveryDate: purchase?.deliveryDate ?? '',
    notes: purchase?.notes ?? '', status: purchase?.status ?? 'open',
    returnStart: purchase?.returnStart ?? 'purchase', returnDays: purchase?.returnDays?.toString() ?? '',
    returnDeadline: purchase?.returnDeadline ?? '', warrantyMonths: purchase?.warranty?.months?.toString() ?? '',
    warrantyEnd: purchase?.warranty?.end ?? '', priceAmount: fraction ? whole + decimalSeparator + fraction : whole,
    currency: price?.currency ?? '',
  };
}

export function validatePurchase(draft: PurchaseDraft, today: string, originalDate?: string):
  { fields: PurchaseFields; errors?: never } | { fields?: never; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const result = draftSchema.safeParse(draft);
  if (!result.success) {
    for (const issue of result.error.issues) errors[issue.path[0] as keyof PurchaseDraft] ??= issue.message;
  }
  const purchaseDate = draft.purchaseDate;
  const deliveryDate = draft.deliveryDate;
  const returnStart = draft.returnStart === 'delivery' ? deliveryDate : purchaseDate;
  if (!errors.purchaseDate && purchaseDate !== originalDate && purchaseDate > today) {
    errors.purchaseDate = 'Purchase date must be today or earlier.';
  }
  if (!errors.deliveryDate && isCalendarDate(purchaseDate) && deliveryDate && deliveryDate < purchaseDate) {
    errors.deliveryDate = 'Delivery date must be on or after purchase.';
  }
  if (draft.returnStart === 'delivery' && !deliveryDate) errors.deliveryDate = 'Enter the delivery date to use this return start.';
  if (isCalendarDate(returnStart) && !errors.returnDeadline) {
    if (draft.returnDeadline && draft.returnDeadline < returnStart) {
      errors.returnDeadline = 'Deadline must be on or after the return start.';
    } else if (!draft.returnDeadline && draft.returnDays.trim() && !errors.returnDays && !addDays(returnStart, Number(draft.returnDays))) {
      errors.returnDays = 'The deadline must fall within year 9999.';
    }
  }
  if (isCalendarDate(purchaseDate) && !errors.warrantyEnd) {
    if (draft.warrantyEnd && draft.warrantyEnd < purchaseDate) {
      errors.warrantyEnd = 'Warranty end must be on or after purchase.';
    } else if (!draft.warrantyEnd && draft.warrantyMonths.trim() && !errors.warrantyMonths && !addMonths(purchaseDate, Number(draft.warrantyMonths))) {
      errors.warrantyMonths = 'The warranty must end within year 9999.';
    }
  }
  let price: PurchaseFields['price'];
  if (draft.priceAmount.trim()) {
    const digits = currencyPrecision.get(draft.currency);
    if (digits === undefined) {
      errors.currency = 'Select a currency for this price.';
    } else {
      const minorUnits = parsePrice(draft.priceAmount.trim(), digits);
      if (minorUnits === undefined) {
        errors.priceAmount = digits === 0 ? 'Enter a nonnegative whole amount.'
          : `Enter a nonnegative amount with up to ${digits} decimal places.`;
      } else {
        price = { currency: draft.currency, minorUnits };
      }
    }
  }
  if (!result.success || Object.keys(errors).length) return { errors };
  const data = result.data;
  return {
    fields: {
      name: data.name, purchaseDate: data.purchaseDate, retailer: data.retailer || undefined,
      deliveryDate: data.deliveryDate || undefined, notes: data.notes || undefined, status: data.status,
      returnStart: data.returnStart, returnDays: data.returnDays, returnDeadline: data.returnDeadline || undefined,
      warranty: data.warrantyMonths || data.warrantyEnd
        ? { months: data.warrantyMonths, end: data.warrantyEnd || undefined } : undefined,
      price,
    },
  };
}

export function purchaseView(purchase: Purchase, today: string) {
  const start = purchase.returnStart === 'delivery' ? purchase.deliveryDate : purchase.purchaseDate;
  const deadline = purchase.returnDeadline ??
    (start && purchase.returnDays !== undefined ? addDays(start, purchase.returnDays) : undefined);
  const warrantyEnd = purchase.warranty?.end ??
    (purchase.warranty?.months ? addMonths(purchase.purchaseDate, purchase.warranty.months) : undefined);
  const returnDays = deadline ? daysUntil(deadline, today) : undefined;
  const warrantyDays = warrantyEnd ? daysUntil(warrantyEnd, today) : undefined;

  const returnStatus = purchase.status !== 'open' ? undefined : returnDays === undefined ? 'Not set'
    : returnDays < 0 ? 'Expired' : returnDays === 0 ? 'Last day' : returnDays <= 7 ? 'Due soon' : 'Open';
  const warrantyStatus = purchase.status === 'returned' ? undefined : warrantyDays === undefined ? 'Not set'
    : warrantyDays < 0 ? 'Expired' : warrantyDays <= 30 ? 'Expiring soon' : 'Active';

  return { purchase, deadline, warrantyEnd, returnDays, warrantyDays, returnStatus, warrantyStatus };
}

export type PurchaseView = ReturnType<typeof purchaseView>;

export function normalizeSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ß', 'ss').replaceAll('ς', 'σ').trim();
}

export function matchesSearch(purchase: Purchase, query: string): boolean {
  const term = normalizeSearch(query);
  return [purchase.name, purchase.retailer, purchase.notes].some(value => normalizeSearch(value ?? '').includes(term));
}

export const emptyFilters = { query: '', purchase: '', returns: '', warranty: '', retailer: '', currency: '' };
export type Filters = typeof emptyFilters;
export const sortOptions = ['Purchase date', 'Return deadline', 'Warranty end', 'Retailer', 'Price'] as const;
export type Sort = typeof sortOptions[number];

function sortValue(row: PurchaseView, sort: Sort): string | bigint | undefined {
  switch (sort) {
    case 'Purchase date': return row.purchase.purchaseDate;
    case 'Return deadline': return row.deadline;
    case 'Warranty end': return row.warrantyEnd;
    case 'Retailer': return row.purchase.retailer;
    case 'Price': return row.purchase.price && BigInt(row.purchase.price.minorUnits);
  }
}

function sortRows(a: PurchaseView, b: PurchaseView, sort: Sort, ascending: boolean): number {
  const left = sortValue(a, sort);
  const right = sortValue(b, sort);
  if (left === undefined && right !== undefined) return 1;
  if (right === undefined && left !== undefined) return -1;
  let comparison = 0;
  if (typeof left === 'string' && typeof right === 'string') comparison = left.localeCompare(right);
  if (typeof left === 'bigint' && typeof right === 'bigint') comparison = left < right ? -1 : left > right ? 1 : 0;
  return comparison * (ascending ? 1 : -1) || a.purchase.id.localeCompare(b.purchase.id);
}

export function filterPurchases(rows: PurchaseView[], filters: Filters, sort: Sort, ascending: boolean): PurchaseView[] {
  const effectiveSort = sort === 'Price' && !filters.currency ? 'Purchase date' : sort;
  return rows.filter(row => matchesSearch(row.purchase, filters.query)
    && (!filters.purchase || row.purchase.status === filters.purchase)
    && (!filters.returns || row.returnStatus === filters.returns)
    && (!filters.warranty || row.warrantyStatus === filters.warranty)
    && (!filters.retailer || row.purchase.retailer === filters.retailer)
    && (!filters.currency || row.purchase.price?.currency === filters.currency))
    .sort((a, b) => sortRows(a, b, effectiveSort, ascending));
}
