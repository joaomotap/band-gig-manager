import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DEFAULTS = { country: "PT", status: "scheduled", visibility: "published" };

export class DuplicateGig extends Error {
  constructor(existing) {
    super("A gig on this date at this venue already exists.");
    this.existing = existing;
  }
}

const plain = (value) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const slug = (value) => plain(value).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
const venueKey = (value) => plain(value).replace(/[^\p{L}\p{N}]+/gu, "");

// All gigs live in one JSON file. Writes are synchronous, so two requests can never
// interleave, and go through a temporary file, so a crash cannot leave half a file.
export function openStore({ dir, seedFile, now = () => new Date() }) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "gigs.json");
  const log = join(dir, "changes.jsonl");
  if (!existsSync(file)) writeAtomically(JSON.parse(readFileSync(seedFile, "utf8")));

  // An unreadable file stops start-up on purpose: seeding over it would lose the real data.
  let gigs = JSON.parse(readFileSync(file, "utf8"));

  function writeAtomically(next) {
    const temp = `${file}.tmp`;
    writeFileSync(temp, `${JSON.stringify(next, null, 2)}\n`);
    if (existsSync(file)) copyFileSync(file, `${file}.bak`);
    renameSync(temp, file);
  }

  function commit(action, agent, before, after) {
    const next = before ? gigs.map((gig) => (gig.id === before.id ? after : gig)) : [...gigs, after];
    writeAtomically(next);
    gigs = next;
    appendFileSync(log, `${JSON.stringify({ at: now().toISOString(), agent, action, id: after.id, before, after })}\n`);
    return after;
  }

  function refuseDuplicate(candidate) {
    const existing = gigs.find(
      (gig) =>
        gig.id !== candidate.id &&
        !gig.deletedAt &&
        gig.date === candidate.date &&
        venueKey(gig.venue) === venueKey(candidate.venue),
    );
    if (existing) throw new DuplicateGig(existing);
  }

  function newId({ date, venue }) {
    const base = [date, slug(venue)].filter(Boolean).join("-");
    let id = base;
    for (let n = 2; gigs.some((gig) => gig.id === id); n += 1) id = `${base}-${n}`;
    return id;
  }

  // Drop cleared fields so the stored gig holds only what is known.
  function tidy(gig) {
    const clean = Object.fromEntries(Object.entries(gig).filter(([, value]) => value !== null));
    if (clean.notes) {
      clean.notes = Object.fromEntries(Object.entries(clean.notes).filter(([, value]) => value !== null));
      if (!Object.keys(clean.notes).length) delete clean.notes;
    }
    return clean;
  }

  return {
    all: () => gigs,
    get: (id) => gigs.find((gig) => gig.id === id),

    create(fields, agent) {
      refuseDuplicate(fields);
      const at = now().toISOString();
      const gig = tidy({ id: newId(fields), ...DEFAULTS, ...fields, createdAt: at, updatedAt: at });
      return commit("create", agent, null, gig);
    },

    update(gig, changes, agent) {
      const notes = changes.notes ? { ...gig.notes, ...changes.notes } : changes.notes;
      const after = tidy({ ...gig, ...changes, ...(notes !== undefined && { notes }), updatedAt: now().toISOString() });
      refuseDuplicate(after);
      return commit("update", agent, gig, after);
    },

    remove(gig, agent) {
      const at = now().toISOString();
      return commit("delete", agent, gig, { ...gig, deletedAt: at, updatedAt: at });
    },

    restore(gig, agent) {
      const { deletedAt, ...rest } = gig;
      refuseDuplicate(rest);
      return commit("restore", agent, gig, { ...rest, updatedAt: now().toISOString() });
    },

    changes(limit) {
      if (!existsSync(log)) return [];
      return readFileSync(log, "utf8").trim().split("\n").slice(-limit).reverse().map((line) => JSON.parse(line));
    },
  };
}
