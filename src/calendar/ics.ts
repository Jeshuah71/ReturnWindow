import { purchaseView, type Purchase } from '../domain/purchases';

const encoder = new TextEncoder();
const deadlineLabels = { return: 'Return deadline', warranty: 'Warranty expiration' } as const;

function escapeText(value: string): string {
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/[;,]/g, '\\$&');
}

function foldLine(line: string): string {
  let folded = '';
  let octets = 0;
  for (const character of line) {
    const width = encoder.encode(character).length;
    if (octets + width > 75) {
      folded += '\r\n ';
      octets = 1;
    }
    folded += character;
    octets += width;
  }
  return folded;
}

export function serializeCalendar(purchases: readonly Purchase[], today: string, generatedAt: Date): string | undefined {
  const stamp = generatedAt.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const events: string[] = [];

  function appendEvent(purchase: Purchase, kind: keyof typeof deadlineLabels, date: string) {
    const label = deadlineLabels[kind];
    const summary = escapeText(purchase.retailer
      ? label + ' — ' + purchase.name + ' (' + purchase.retailer + ')'
      : label + ' — ' + purchase.name);
    events.push('BEGIN:VEVENT', 'UID:' + purchase.id + '-' + kind + '@returnwindow',
      'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + date.replace(/-/g, ''), 'SUMMARY:' + summary);
    for (const trigger of ['-P3D', '-P1D']) {
      events.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:' + trigger, 'DESCRIPTION:' + summary, 'END:VALARM');
    }
    events.push('END:VEVENT');
  }

  for (const purchase of purchases) {
    const view = purchaseView(purchase, today);
    if (view.returnStatus && view.deadline && view.deadline >= today) appendEvent(purchase, 'return', view.deadline);
    if (view.warrantyStatus && view.warrantyEnd && view.warrantyEnd >= today) appendEvent(purchase, 'warranty', view.warrantyEnd);
  }
  if (!events.length) return undefined;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ReturnWindow//Calendar Reminders//EN',
    ...events, 'END:VCALENDAR'];
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
