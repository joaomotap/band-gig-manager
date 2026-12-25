// A gig belongs to its evening: it stays "upcoming" until 06:00 the next morning, Lisbon time.
const ROLLOVER_HOUR = 6;

const lisbon = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Lisbon",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

// Read the wall clock instead of subtracting six hours, which is wrong on clock-change nights.
export function currentGigDate(now = new Date()) {
  const parts = Object.fromEntries(lisbon.formatToParts(now).map((p) => [p.type, p.value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  if (Number(parts.hour) >= ROLLOVER_HOUR) return today;
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

export function whenIs(gig, now) {
  return gig.date >= currentGigDate(now) ? "upcoming" : "past";
}

const sortKey = (gig) => `${gig.date} ${gig.time ?? "99:99"} ${gig.id}`;

export function bySoonest(a, b) {
  return sortKey(a) < sortKey(b) ? -1 : 1;
}

export function byLatest(a, b) {
  return -bySoonest(a, b);
}

export function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
