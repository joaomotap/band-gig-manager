import { createHash, timingSafeEqual } from "node:crypto";

const MIN_KEY_LENGTH = 24;
const digest = (value) => createHash("sha256").update(value).digest();

// API_KEYS="instinct:<key>,claude:<key>". A bad entry is skipped, not fatal:
// a typo in one key must not take the public page down.
export function loadKeys(raw = "", warn = console.warn) {
  const keys = [];
  raw.split(",").map((entry) => entry.trim()).filter(Boolean).forEach((entry, index) => {
    const split = entry.indexOf(":");
    const name = entry.slice(0, split).trim();
    const key = entry.slice(split + 1).trim();
    if (split < 1 || !/^[\w-]{1,40}$/.test(name) || key.length < MIN_KEY_LENGTH) {
      warn(`API_KEYS entry ${index + 1} ignored: expected name:key, with a key of at least ${MIN_KEY_LENGTH} characters`);
      return;
    }
    keys.push({ name, hash: digest(key) });
  });
  if (!keys.length) warn("No usable API_KEYS: gigs can be read but not changed.");
  return keys;
}

// Sets req.agent to the key's name. A wrong key is always refused, even on public reads,
// so an agent finds out straight away.
export function authenticate(keys) {
  return (req, res, next) => {
    const header = req.get("authorization");
    if (!header) return next();
    const token = /^Bearer\s+(\S+)$/i.exec(header)?.[1];
    const hash = token && digest(token);
    const match = hash && keys.find((key) => timingSafeEqual(key.hash, hash));
    if (!match) return unauthorized(res, "The API key is not valid.");
    req.agent = match.name;
    next();
  };
}

export function requireKey(req, res, next) {
  if (req.agent) return next();
  unauthorized(res, "This needs an API key. Send it in the header: Authorization: Bearer <key>");
}

function unauthorized(res, message) {
  res.set("WWW-Authenticate", "Bearer").status(401).json({ error: { code: "unauthorized", message } });
}
