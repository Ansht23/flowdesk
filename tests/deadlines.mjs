import { test } from "node:test";
import assert from "node:assert/strict";
import { matchesDeadline } from "../lib/model.ts";
test("Open task deadlines use inclusive UTC date boundaries across years", () => {
  const check = (due, filter, lane = 0) =>
    matchesDeadline({ due, lane }, filter, "2026-12-31");
  assert.equal(check("2026-12-30", "Overdue"), true);
  assert.equal(check("2026-12-30", "Overdue", 3), false);
  assert.equal(check("2026-12-31", "Due today"), true);
  assert.equal(check("2026-12-31", "Next 7 days"), false);
  assert.equal(check("2027-01-07", "Next 7 days"), true);
  assert.equal(check("2027-01-08", "Next 7 days"), false);
  assert.equal(check("", "Overdue"), false);
  assert.equal(check("", "No date"), true);
  assert.equal(check("", "All dates", 3), true);
});
