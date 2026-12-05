import { describe, expect, it } from 'vitest';
import type { Purchase } from '../domain/purchases';
import { serializeCalendar } from './ics';

const today = '2026-03-20';
const stamp = new Date('2026-03-21T04:05:06.789Z');
const open: Purchase = {
  id: 'cc155ad1-a552-4b7b-90fe-1fe1243e3650',
  name: 'Camera', retailer: 'Shop', price: { currency: 'USD', minorUnits: '12345' }, notes: 'Private note',
  status: 'open', purchaseDate: '2026-01-31', returnStart: 'purchase',
  returnDeadline: today, returnDays: 0, warranty: { months: 2 },
};

describe('serializeCalendar', () => {
  it('includes today, derived warranty dates, and two alarms per one-day event', () => {
    const result = serializeCalendar([open], today, stamp);
    expect(result).toMatch(/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\nPRODID:/);
    expect(result).toContain('DTSTAMP:20260321T040506Z\r\n');
    expect(result).toContain('DTSTART;VALUE=DATE:20260320\r\nSUMMARY:Return deadline — Camera (Shop)\r\n');
    expect(result).toContain('DTSTART;VALUE=DATE:20260331\r\nSUMMARY:Warranty expiration — Camera (Shop)\r\n');
    expect(result?.match(/ACTION:DISPLAY\r\nTRIGGER:-P3D\r\nDESCRIPTION:/g)).toHaveLength(2);
    expect(result?.match(/ACTION:DISPLAY\r\nTRIGGER:-P1D\r\nDESCRIPTION:/g)).toHaveLength(2);
    expect(result).not.toMatch(/DTEND|TZID|DURATION|12345|Private note/);
    expect(result).toMatch(/END:VCALENDAR\r\n$/);
  });

  it('omits returned items, kept returns, expired deadlines and unset deadlines', () => {
    const kept = { ...open, status: 'kept' } as const;
    const returned = { ...open, status: 'returned' } as const;
    const expired = { ...open, returnDeadline: '2026-03-19', warranty: { end: '2026-03-19' } };
    const unset = { ...open, returnDeadline: undefined, returnDays: undefined, warranty: undefined };
    expect(serializeCalendar([returned, expired, unset], today, stamp)).toBeUndefined();
    const result = serializeCalendar([kept, returned, expired, unset], today, stamp);
    expect(result?.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(result).toContain('-warranty@returnwindow');
  });

  it('keeps distinct kind UIDs stable after edits and across single and bulk exports', () => {
    const uidLines = (content: string | undefined) => content?.match(/^UID:.*$/gm);
    const edited = { ...open, name: 'New name', returnDeadline: '2026-04-01', warranty: { end: '2027-01-31' } };
    const uids = uidLines(serializeCalendar([open], today, stamp));
    expect(uids).toHaveLength(2);
    expect(new Set(uids).size).toBe(2);
    expect(uidLines(serializeCalendar([edited], today, new Date('2026-03-22')))).toEqual(uids);
    expect(uidLines(serializeCalendar([edited, { ...edited, id: 'a26c08b1-ddee-49d0-846c-8b555f73fa98' }], today, stamp))
      ?.slice(0, 2)).toEqual(uids);
  });

  it('preserves both supported calendar year bounds', () => {
    const purchase = { ...open, purchaseDate: '0001-01-01', returnDeadline: '0001-01-01', warranty: { end: '9999-12-31' } };
    const result = serializeCalendar([purchase], '0001-01-01', stamp);
    expect(result).toContain('DTSTART;VALUE=DATE:00010101\r\n');
    expect(result).toContain('DTSTART;VALUE=DATE:99991231\r\n');
  });

  it('escapes text and folds at 75 UTF-8 octets without splitting characters', () => {
    const emoji = '📷'.repeat(40);
    const purchase = { ...open, name: 'Film\\kit, wide;\r\nBEGIN:VEVENT\rEND:VEVENT\n' + emoji, retailer: 'Café, West' };
    const result = serializeCalendar([purchase], today, stamp) ?? '';
    expect(result).toContain('\r\n ');
    expect(result.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    for (const line of result.split('\r\n')) {
      const bytes = new TextEncoder().encode(line);
      expect(bytes.length).toBeLessThanOrEqual(75);
      expect(new TextDecoder().decode(bytes)).toBe(line);
    }
    const unfolded = result.replace(/\r\n /g, '');
    expect(unfolded).toContain('SUMMARY:Return deadline — Film\\\\kit\\, wide\\;\\nBEGIN:VEVENT\\nEND:VEVENT\\n' + emoji + ' (Café\\, West)\r\n');
    expect(unfolded.match(/^BEGIN:VEVENT$/gm)).toHaveLength(2);
  });
});
