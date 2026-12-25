import { isCalendarDate } from "./dates.js";

export const STATUSES = ["scheduled", "sold_out", "postponed", "cancelled"];
export const VISIBILITIES = ["published", "draft"];

const text = (max) => (value) => {
  if (typeof value !== "string") return { error: "must be text" };
  const clean = value.trim().replace(/\s+/g, " ");
  if (!clean) return { error: "must not be empty" };
  if (clean.length > max) return { error: `must be at most ${max} characters` };
  return { value: clean };
};

const oneOf = (options) => (value) =>
  options.includes(value) ? { value } : { error: `must be one of: ${options.join(", ")}` };

function httpsUrl(value) {
  const error = "must be a full link starting with https://";
  if (typeof value !== "string" || value.length > 1000) return { error };
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return { error };
    return { value: url.href };
  } catch {
    return { error };
  }
}

function notes(value) {
  const error = 'must be an object such as {"pt": "...", "en": "..."}; each text at most 500 characters';
  if (value === null || typeof value !== "object" || Array.isArray(value)) return { error };
  const clean = {};
  for (const [lang, note] of Object.entries(value)) {
    if (lang !== "pt" && lang !== "en") return { error };
    if (note === null) {
      clean[lang] = null;
      continue;
    }
    const result = text(500)(note);
    if (result.error) return { error };
    clean[lang] = result.value;
  }
  return { value: clean };
}

const FIELDS = {
  date: (v) =>
    typeof v === "string" && isCalendarDate(v)
      ? { value: v }
      : { error: "must be a real date written YYYY-MM-DD, for example 2027-03-14" },
  time: (v) =>
    typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
      ? { value: v }
      : { error: "must be 24-hour Lisbon time written HH:MM, for example 21:30" },
  venue: text(120),
  city: text(80),
  country: (v) =>
    typeof v === "string" && /^[A-Za-z]{2}$/.test(v)
      ? { value: v.toUpperCase() }
      : { error: "must be a two-letter country code, for example PT or ES" },
  title: text(160),
  with: text(200),
  price: text(80),
  ticketUrl: httpsUrl,
  posterUrl: httpsUrl,
  notes,
  status: oneOf(STATUSES),
  visibility: oneOf(VISIBILITIES),
};

const REQUIRED = ["date", "venue", "city"];
const HAS_DEFAULT = ["country", "status", "visibility"];

// Returns { value } or { fields: [{ field, message }] }.
// With partial: true (PATCH) nothing is required, and null clears an optional field.
export function validateGig(input, { partial = false } = {}) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    return {
      fields: [{ field: "(body)", message: "send a JSON object with the header Content-Type: application/json" }],
    };
  }

  const fields = [];
  const value = {};

  for (const [field, raw] of Object.entries(input)) {
    if (!Object.hasOwn(FIELDS, field)) {
      fields.push({ field, message: `unknown field; allowed fields: ${Object.keys(FIELDS).join(", ")}` });
      continue;
    }
    if (raw === null) {
      if (REQUIRED.includes(field) || HAS_DEFAULT.includes(field)) {
        fields.push({ field, message: "cannot be cleared" });
      } else if (partial) {
        value[field] = null;
      }
      continue;
    }
    const result = FIELDS[field](raw);
    if (result.error) fields.push({ field, message: result.error });
    else value[field] = result.value;
  }

  if (partial) {
    if (!fields.length && !Object.keys(value).length) {
      fields.push({ field: "(body)", message: "send at least one field to change" });
    }
  } else {
    for (const field of REQUIRED) {
      if (!Object.hasOwn(input, field)) fields.push({ field, message: "is required" });
    }
  }

  return fields.length ? { fields } : { value };
}
