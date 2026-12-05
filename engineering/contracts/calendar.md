# Calendar export contract

[CAL-01–06](../specifications/REQUIREMENTS.md) and
[architecture section 3](../specifications/ARCHITECTURE.md#3-dates-deadlines-and-calendar-export)
govern this feature.

- [\`serializeCalendar\`](../../src/calendar/ics.ts) takes validated purchases
  with UUID identifiers, a local calendar date in YYYY-MM-DD form and a
  generation timestamp. It returns UTF-8-ready iCalendar text or \`undefined\`
  when there are no eligible deadlines. It shares purchase deadline calculation
  and status eligibility with the dashboard.
- Each event uses a date-only start and the implicit one-day duration,
  a purchase ID and deadline kind UID, and display alarms at -P3D and -P1D.
  Item name, retailer and deadline type appear in escaped text fields.
- The dashboard uses the same serializer for one purchase or the entire
  library, even when filters are active. It reads the current local date on
  confirmation and hands the resulting file to the browser download manager.
  Export leaves library data unchanged. The external calendar controls
  imported events, re-import handling and notifications.
