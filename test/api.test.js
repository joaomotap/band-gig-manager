import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { loadKeys } from "../src/auth.js";
import { openStore } from "../src/store.js";
import { GIG, KEY, seedFile, start } from "./helpers.js";

test("the 2026 tour is in the archive from the start", async (t) => {
  const { api } = await start(t);
  const { body } = await api("GET", "/gigs?when=past", null, { key: null });
  assert.equal(body.count, 6);
  assert.equal(body.gigs[0].venue, "Maus Hábitos");
  assert.equal((await api("GET", "/gigs", null, { key: null })).body.count, 0);
});

test("add, change, clear, delete and restore a gig", async (t) => {
  const { api, page } = await start(t);
  const added = await api("POST", "/gigs", GIG);
  assert.equal(added.status, 201);
  assert.equal(added.body.gig.id, "2027-03-13-sala-exemplo");
  assert.equal(added.body.gig.when, "upcoming");
  assert.match(await page(), /Sala Exemplo/);

  const path = `/gigs/${added.body.gig.id}`;
  const edited = await api("PATCH", path, { price: "10 €", notes: { pt: "Olá", en: "Hello" } });
  assert.equal(edited.body.gig.price, "10 €");
  assert.equal(edited.body.gig.city, "Braga");
  const cleared = await api("PATCH", path, { price: null, notes: { en: null } });
  assert.ok(!("price" in cleared.body.gig));
  assert.deepEqual(cleared.body.gig.notes, { pt: "Olá" });

  assert.equal((await api("DELETE", path)).status, 200);
  assert.doesNotMatch(await page(), /Sala Exemplo/);
  assert.equal((await api("GET", path, null, { key: null })).status, 404);
  assert.equal((await api("PATCH", path, { price: "5 €" })).status, 409);
  assert.equal((await api("POST", `${path}/restore`)).status, 200);
  assert.match(await page(), /Sala Exemplo/);
});

test("changes need a valid key, and the public cannot see the change log", async (t) => {
  const { api, page } = await start(t);
  const id = "/gigs/2026-06-27-piolho";
  for (const key of [null, "wrong-key-wrong-key-wrong-key"]) {
    assert.equal((await api("POST", "/gigs", GIG, { key })).status, 401);
    assert.equal((await api("PATCH", id, { city: "X" }, { key })).status, 401);
    assert.equal((await api("DELETE", id, null, { key })).status, 401);
    assert.equal((await api("POST", `${id}/restore`, null, { key })).status, 401);
    assert.equal((await api("GET", "/changes", null, { key })).status, 401);
    assert.equal((await api("GET", "/gigs?include=drafts", null, { key })).status, 401);
  }
  assert.doesNotMatch(await page(), /Sala Exemplo/);
});

test("drafts stay hidden from the public until published", async (t) => {
  const { api, page } = await start(t);
  const { body } = await api("POST", "/gigs", { ...GIG, visibility: "draft" });
  const path = `/gigs/${body.gig.id}`;

  assert.doesNotMatch(await page(), /Sala Exemplo/);
  assert.equal((await api("GET", path, null, { key: null })).status, 404);
  assert.equal((await api("GET", "/gigs?when=all", null, { key: null })).body.count, 6);
  assert.equal((await api("GET", "/gigs?when=all")).body.count, 6);
  assert.equal((await api("GET", "/gigs?include=drafts")).body.count, 1);

  await api("PATCH", path, { visibility: "published" });
  assert.match(await page(), /Sala Exemplo/);
});

test("a deleted draft needs include=deleted and a key", async (t) => {
  const { api } = await start(t);
  const { body } = await api("POST", "/gigs", { ...GIG, visibility: "draft" });
  await api("DELETE", `/gigs/${body.gig.id}`);
  assert.equal((await api("GET", "/gigs?include=drafts")).body.count, 0);
  assert.equal((await api("GET", "/gigs?include=deleted")).body.count, 1);
});

test("the same date and venue is refused, whatever the accents or case", async (t) => {
  const { api } = await start(t);
  await api("POST", "/gigs", GIG);
  const again = await api("POST", "/gigs", { ...GIG, venue: "SALA  EXÊMPLO" });
  assert.equal(again.status, 409);
  assert.equal(again.body.error.existing.id, "2027-03-13-sala-exemplo");

  const other = await api("POST", "/gigs", { ...GIG, date: "2027-03-14" });
  assert.equal((await api("PATCH", `/gigs/${other.body.gig.id}`, { date: GIG.date })).status, 409);

  const first = "/gigs/2027-03-13-sala-exemplo";
  await api("DELETE", first);
  const replacement = await api("POST", "/gigs", GIG);
  assert.equal(replacement.body.gig.id, "2027-03-13-sala-exemplo-2");
  assert.equal((await api("POST", `${first}/restore`)).status, 409);
});

test("bad input is refused and every problem is named", async (t) => {
  const { api } = await start(t);
  const { status, body } = await api("POST", "/gigs", {
    date: "14/03/2027", time: "9pm", venue: " ", ticketUrl: "javascript:alert(1)", posterUrl: "http://x.pt/a.jpg",
    status: "maybe", notes: { fr: "non" }, venu: "typo",
  });
  assert.equal(status, 422);
  assert.deepEqual(
    body.error.fields.map((f) => f.field).sort(),
    ["city", "date", "notes", "posterUrl", "status", "ticketUrl", "time", "venu", "venue"],
  );
  assert.equal((await api("POST", "/gigs", null, { raw: "{oops" })).status, 400);
  assert.equal((await api("POST", "/gigs", null, { raw: `{"venue":"${"a".repeat(40000)}"}` })).status, 413);
  assert.equal((await api("POST", "/gigs", null, { raw: "[]" })).status, 422);
  assert.equal((await api("POST", "/gigs")).status, 422);
  assert.equal((await api("POST", "/gigs", null, { raw: '{"__proto__":{"a":1},"constructor":1}' })).status, 422);
  assert.equal((await api("PATCH", "/gigs/2026-06-27-piolho", {})).status, 422);
  assert.equal((await api("PATCH", "/gigs/2026-06-27-piolho", { venue: null })).status, 422);
  assert.equal((await api("GET", "/gigs?when=soon")).status, 422);
  assert.equal((await api("GET", "/nothing")).status, 404);
});

test("the change log names the agent and keeps before and after", async (t) => {
  const { api } = await start(t);
  await api("PATCH", "/gigs/2026-06-27-piolho", { price: "5 €" });
  await api("DELETE", "/gigs/2026-06-27-piolho", null, { key: "another-test-key-000000000002" });
  const { changes } = (await api("GET", "/changes")).body;
  assert.deepEqual(changes.map((c) => [c.agent, c.action]), [["other", "delete"], ["instinct", "update"]]);
  assert.equal(changes[1].before.price, undefined);
  assert.equal(changes[1].after.price, "5 €");
  assert.doesNotMatch(JSON.stringify(changes), new RegExp(KEY));
});

test("gigs survive a restart, and the seed is not loaded again", async (t) => {
  const { api, dir } = await start(t);
  await api("POST", "/gigs", GIG);
  await api("DELETE", "/gigs/2026-06-27-piolho");
  const reopened = openStore({ dir, seedFile });
  assert.equal(reopened.get("2027-03-13-sala-exemplo").city, "Braga");
  assert.ok(reopened.get("2026-06-27-piolho").deletedAt);
  assert.equal(reopened.all().length, 7);
});

test("a damaged data file stops start-up and is left untouched", async (t) => {
  const { dir } = await start(t);
  writeFileSync(join(dir, "gigs.json"), "{damaged");
  assert.throws(() => openStore({ dir, seedFile }));
  assert.equal(readFileSync(join(dir, "gigs.json"), "utf8"), "{damaged");
});

test("bad API_KEYS entries are skipped without printing the key", () => {
  const warnings = [];
  const keys = loadKeys("short:abc,:nonamenonamenonamenoname,good:abcdefghijklmnopqrstuvwxyz,", (m) => warnings.push(m));
  assert.deepEqual(keys.map((k) => k.name), ["good"]);
  assert.equal(warnings.length, 2);
  assert.doesNotMatch(warnings.join(), /abc|noname/);
});

test("the agent guide is public and never needs guessing", async (t) => {
  const { base } = await start(t);
  const res = await fetch(`${base}/api/v1/docs`);
  assert.match(res.headers.get("content-type"), /text\/plain/);
  assert.match(await res.text(), /https:\/\/gigs\.test\/api\/v1\/gigs/);
});
