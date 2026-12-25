import assert from "node:assert/strict";
import { test } from "node:test";
import { currentGigDate, isCalendarDate, whenIs } from "../src/dates.js";

const at = (iso) => currentGigDate(new Date(iso));

test("a gig stays upcoming until 06:00 the next morning in winter (UTC+0)", () => {
  assert.equal(at("2027-01-16T05:59:00Z"), "2027-01-15");
  assert.equal(at("2027-01-16T06:00:00Z"), "2027-01-16");
});

test("and in summer (UTC+1)", () => {
  assert.equal(at("2026-07-18T04:59:00Z"), "2026-07-17");
  assert.equal(at("2026-07-18T05:00:00Z"), "2026-07-18");
});

test("and on both clock-change mornings", () => {
  assert.equal(at("2027-03-28T04:59:00Z"), "2027-03-27"); // clocks go forward
  assert.equal(at("2027-03-28T05:00:00Z"), "2027-03-28");
  assert.equal(at("2027-10-31T05:59:00Z"), "2027-10-30"); // clocks go back
  assert.equal(at("2027-10-31T06:00:00Z"), "2027-10-31");
});

test("the rollover crosses a year end", () => {
  assert.equal(at("2027-01-01T02:00:00Z"), "2026-12-31");
  assert.equal(whenIs({ date: "2026-12-31" }, new Date("2027-01-01T02:00:00Z")), "upcoming");
  assert.equal(whenIs({ date: "2026-12-31" }, new Date("2027-01-01T06:00:00Z")), "past");
});

test("only real dates are accepted", () => {
  assert.ok(isCalendarDate("2028-02-29"));
  for (const bad of ["2027-02-29", "2027-13-01", "14/03/2027", "2027-3-4", ""]) assert.ok(!isCalendarDate(bad), bad);
});
