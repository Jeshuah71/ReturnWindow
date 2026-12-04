import { describe, expect, it } from 'vitest';
import { addDays, addMonths, daysUntil, isCalendarDate } from './dates';
import {
  decimalSeparator, emptyFilters, filterPurchases, formatPrice, purchaseView, toDraft, validatePurchase,
  type Purchase, type PurchaseDraft,
} from './purchases';

const today = '2026-12-04';
const draft = (values: Partial<PurchaseDraft> = {}) => ({ ...toDraft(today), name: 'Café grinder', ...values });
const purchase = (values: Partial<Purchase> = {}): Purchase => ({
  id: 'purchase', name: 'Café grinder', purchaseDate: '2026-01-31', status: 'open', returnStart: 'purchase', ...values,
});

describe('calendar dates', () => {
  it.each([
    ['2026-03-10', 0, '2026-03-10'],
    ['2026-03-10', 30, '2026-04-09'],
    ['2026-01-31', 30, '2026-03-02'],
    ['2028-01-31', 30, '2028-03-01'],
    ['2026-12-15', 30, '2027-01-14'],
    ['0001-01-01', 1, '0001-01-02'],
    ['0099-12-31', 1, '0100-01-01'],
    ['9999-12-31', 1, undefined],
  ])('adds whole days to %s', (start, days, expected) => expect(addDays(start, days)).toBe(expected));

  it.each([
    ['2026-01-31', 1, '2026-02-28'],
    ['2028-01-31', 1, '2028-02-29'],
    ['2028-02-29', 12, '2029-02-28'],
    ['2026-08-31', 6, '2027-02-28'],
    ['0096-01-31', 1, '0096-02-29'],
    ['9999-12-01', 1, undefined],
  ])('clamps month additions from %s', (start, months, expected) => expect(addMonths(start, months)).toBe(expected));

  it('rejects impossible or noncanonical dates and counts across DST', () => {
    for (const invalid of ['0000-12-31', '10000-01-01', '2026-02-29', '2026-1-01', '2026-01-00']) {
      expect(isCalendarDate(invalid)).toBe(false);
    }
    expect(isCalendarDate('0001-01-01')).toBe(true);
    expect(isCalendarDate('9999-12-31')).toBe(true);
    expect(daysUntil('2026-03-09', '2026-03-07')).toBe(2);
  });
});

describe('purchase validation', () => {
  it('requires only name and date and allows an unchanged future date on edit', () => {
    expect(validatePurchase(draft(), today).fields).toMatchObject({ name: 'Café grinder', purchaseDate: today });
    expect(validatePurchase(draft({ name: ' ', purchaseDate: '' }), today).errors)
      .toMatchObject({ name: expect.any(String), purchaseDate: expect.any(String) });
    const future = draft({ purchaseDate: '2027-01-01' });
    expect(validatePurchase(future, today).errors?.purchaseDate).toBeTruthy();
    expect(validatePurchase(future, today, future.purchaseDate).fields?.purchaseDate).toBe(future.purchaseDate);
  });

  it('validates delivery, selected start, duration bounds and explicit end bounds', () => {
    expect(validatePurchase(draft({ returnStart: 'delivery' }), today).errors?.deliveryDate).toBeTruthy();
    expect(validatePurchase(draft({ deliveryDate: '2026-12-01' }), today).errors?.deliveryDate).toBeTruthy();
    const invalid = draft({ returnStart: 'delivery', deliveryDate: '2026-12-10', returnDays: '-1',
      returnDeadline: '2026-12-09', warrantyMonths: '601', warrantyEnd: '2026-12-03' });
    expect(Object.keys(validatePurchase(invalid, today).errors ?? {}).sort())
      .toEqual(['returnDays', 'returnDeadline', 'warrantyEnd', 'warrantyMonths']);
  });

  it('reports derived date overflow and accepts valid explicit overrides', () => {
    const edge = draft({ purchaseDate: '9999-12-31', returnDays: '1', warrantyMonths: '1' });
    expect(Object.keys(validatePurchase(edge, '9999-12-31').errors ?? {}).sort())
      .toEqual(['returnDays', 'warrantyMonths']);
    expect(validatePurchase({ ...edge, returnDeadline: edge.purchaseDate, warrantyEnd: edge.purchaseDate },
      '9999-12-31').fields).toBeTruthy();
  });

  it('stores exact currency minor units, validates precision, and round trips form data', () => {
    const amount = `9007199254740993${decimalSeparator}01`;
    const withPrice = draft({ priceAmount: amount, currency: 'USD' });
    const fields = validatePurchase(withPrice, today).fields;
    expect(fields?.price).toEqual({ currency: 'USD', minorUnits: '900719925474099301' });
    expect(toDraft(today, { ...purchase(), ...fields }).priceAmount).toBe(amount);
    expect(formatPrice({ currency: 'USD', minorUnits: '900719925474099301' })).toContain('993');
    expect(validatePurchase({ ...withPrice, currency: '' }, today).errors?.currency).toBeTruthy();
    expect(validatePurchase({ ...withPrice, currency: 'JPY' }, today).errors?.priceAmount).toBeTruthy();
    expect(validatePurchase({ ...withPrice, priceAmount: '-1' }, today).errors?.priceAmount).toBeTruthy();
    expect(validatePurchase({ ...withPrice, priceAmount: '0' }, today).fields?.price?.minorUnits).toBe('0');
  });
});

describe('purchase views', () => {
  it('uses delivery when selected and explicit dates when provided', () => {
    const item = purchase({ purchaseDate: '2026-11-20', deliveryDate: '2026-11-25',
      returnStart: 'delivery', returnDays: 14, warranty: { months: 1 } });
    expect(purchaseView(item, today)).toMatchObject({ deadline: '2026-12-09', warrantyEnd: '2026-12-20' });
    expect(purchaseView({ ...item, returnDeadline: '2026-12-01', warranty: { months: 12, end: '2027-06-30' } }, today))
      .toMatchObject({ deadline: '2026-12-01', warrantyEnd: '2027-06-30' });
  });

  it.each([
    ['2026-03-12', 'Open'], ['2026-03-13', 'Due soon'], ['2026-03-19', 'Due soon'],
    ['2026-03-20', 'Last day'], ['2026-03-21', 'Expired'],
  ])('classifies return status on %s', (date, status) => {
    expect(purchaseView(purchase({ returnDeadline: '2026-03-20' }), date).returnStatus).toBe(status);
  });

  it.each([
    ['2027-05-30', 'Active'], ['2027-05-31', 'Expiring soon'],
    ['2027-06-30', 'Expiring soon'], ['2027-07-01', 'Expired'],
  ])('classifies warranty status on %s', (date, status) => {
    expect(purchaseView(purchase({ status: 'kept', warranty: { end: '2027-06-30' } }), date).warrantyStatus).toBe(status);
  });

  it('combines normalized search and filters, preserves history and sorts missing values last', () => {
    const items = [
      purchase({ id: '1', status: 'returned', retailer: 'L’Étage' }),
      purchase({ id: '2', status: 'kept', warranty: { end: '2027-01-01' } }),
      purchase({ id: '3', name: 'Teapot', notes: 'Caféteria', returnDays: 0 }),
    ].map(item => purchaseView(item, today));
    const ids = (filters = emptyFilters, ascending = true) =>
      filterPurchases(items, filters, 'Return deadline', ascending).map(row => row.purchase.id);
    expect(ids()).toEqual(['3', '1', '2']);
    expect(ids(emptyFilters, false)).toEqual(['3', '1', '2']);
    expect(ids({ ...emptyFilters, query: 'CAFE', purchase: 'returned' })).toEqual(['1']);
    expect(ids({ ...emptyFilters, query: 'etage' })).toEqual(['1']);
    expect(ids({ ...emptyFilters, query: 'cafe', returns: 'Expired' })).toEqual(['3']);
    expect(items[0]).toMatchObject({ returnStatus: undefined, warrantyStatus: undefined });
    expect(items[1]).toMatchObject({ returnStatus: undefined, warrantyStatus: 'Expiring soon' });
  });
});
