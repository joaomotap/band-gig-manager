import assert from "node:assert/strict";
import { test } from "node:test";
import { GIG, start } from "./helpers.js";

test("with nothing upcoming the page says so and still shows the archive", async (t) => {
  const { page } = await start(t);
  const html = await page("/pt");
  assert.match(html, /Novas datas em breve/);
  assert.match(html, /<details class="archive">/);
  assert.match(html, /Praia da Tocha/);
});

test("the language follows the browser on / and the address on /pt and /en", async (t) => {
  const { page } = await start(t);
  assert.match(await page("/", { "Accept-Language": "pt-PT,pt;q=0.9,en;q=0.5" }), /<html lang="pt-PT">/);
  assert.match(await page("/", { "Accept-Language": "en-GB" }), /<html lang="en">/);
  assert.match(await page("/", { "Accept-Language": "de" }), /<html lang="en">/);
  assert.match(await page("/pt", { "Accept-Language": "en" }), /<html lang="pt-PT">/);
});

test("gig text cannot inject HTML or close the structured data", async (t) => {
  const { api, page } = await start(t);
  const attack = `</script><script>alert(1)</script><img src=x onerror='a()'>"`;
  await api("POST", "/gigs", {
    ...GIG, venue: attack, city: attack, title: attack, with: attack, price: attack, notes: { en: attack },
    ticketUrl: 'https://x.pt/"><script>alert(1)</script>', posterUrl: "https://x.pt/'onload='a()",
  });
  const html = await page();
  assert.equal(html.match(/<script/g).length, 1);
  assert.equal(html.match(/<\/script>/g).length, 1);
  assert.equal(html.match(/<img /g).length, 1);
  assert.doesNotMatch(html.split("</head>")[1], /<img src=x|'onload/);
  const data = JSON.parse(/ld\+json">(.*?)<\/script>/s.exec(html)[1]);
  assert.equal(data[0].location.name, attack);
});

test("gigs are in order, and a cancelled one is marked but never the headline", async (t) => {
  const { api, page } = await start(t);
  await api("POST", "/gigs", { ...GIG, date: "2027-05-01", venue: "Third" });
  await api("POST", "/gigs", { ...GIG, date: "2027-04-01", venue: "Second" });
  await api("POST", "/gigs", { ...GIG, date: "2027-02-01", venue: "First", status: "cancelled", ticketUrl: "https://x.pt/t" });
  const html = await page();
  assert.ok(html.indexOf('class="featured') < html.indexOf("Second</span>"));
  assert.ok(html.indexOf("Second</span>") < html.indexOf("First</span>"));
  assert.ok(html.indexOf("First</span>") < html.indexOf("Third</span>"));
  assert.match(html, /Cancelled/);
  assert.doesNotMatch(html, /href="https:\/\/x\.pt\/t"/);
});

test("a gig moves to the archive at 06:00 with no edit", async (t) => {
  let clock = new Date("2027-03-14T05:59:00Z");
  const { api, page } = await start(t, { now: () => clock });
  await api("POST", "/gigs", GIG);
  assert.match(await page(), /class="featured/);
  clock = new Date("2027-03-14T06:00:00Z");
  const html = await page();
  assert.doesNotMatch(html, /class="featured/);
  assert.match(html, /past-venue">Sala Exemplo/);
});

test("health, assets and unknown addresses", async (t) => {
  const { base } = await start(t);
  assert.equal((await fetch(`${base}/health`)).status, 200);
  for (const file of ["style.css", "birds.webp", "icon.svg", "share.jpg", "fonts/spray.woff2"]) {
    assert.equal((await fetch(`${base}/${file}`, { redirect: "manual" })).status, 200, file);
  }
  assert.equal((await fetch(`${base}/old-link`, { redirect: "manual" })).status, 302);
});
