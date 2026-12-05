import test from "node:test";
import assert from "node:assert/strict";
import { pendingStep } from "../src/lib/step-checkin.js";

const at = (day, hour = 12) => new Date(Date.UTC(2026, 10, day, hour));
const entry = (step, extra = {}) => ({ id: "entry", step, ...extra });
const selected = (day, hour = 12) => ({
  id: "A04",
  chosenAt: at(day, hour).toISOString(),
});

test("a saved action can be offered a full week later and never the next day", () => {
  const step = selected(10, 23);
  assert.equal(pendingStep([entry(undefined)], at(18)), null);
  assert.equal(pendingStep([entry(step)], at(11)), null);
  assert.equal(pendingStep([entry(step)], at(17, 22)), null);
  assert.equal(pendingStep([entry(step)], at(17, 23)).step.id, "A04");
});

test("dismissed, deleted, temporary, invalid and future actions do not prompt", () => {
  const now = at(20);
  for (const item of [
    entry({ ...selected(10), checkedAt: at(11).toISOString() }),
    entry({ ...selected(10), status: "done" }),
    entry(selected(10), { deletedAt: now.toISOString() }),
    entry(selected(10), { sessionOnly: true }),
    entry({ id: "A04", chosenAt: "invalid" }),
    entry(selected(22)),
  ]) {
    assert.equal(pendingStep([item], now), null);
  }
});

test("offers share one cooldown, and actions from earlier weeks do not pile up", () => {
  const lastOfferedAt = at(17).toISOString();
  const rows = [entry(selected(9)), entry(selected(10)), entry(selected(18), { id: "new" })];
  assert.equal(pendingStep(rows, at(18), lastOfferedAt), null);
  assert.equal(pendingStep(rows, at(24), lastOfferedAt), null);
  assert.equal(pendingStep(rows, at(25), lastOfferedAt).entry.id, "new");
});

test("the most recent eligible choice takes priority", () => {
  const older = entry(selected(8), { id: "older" });
  const newer = entry(selected(10), { id: "newer" });
  const fresh = entry(selected(15), { id: "fresh" });
  assert.equal(pendingStep([older, fresh, newer], at(17)).entry.id, "newer");
});

test("acknowledgments from older app builds still hold off another offer", () => {
  const old = entry({ ...selected(9), checkedAt: at(18).toISOString() });
  assert.equal(pendingStep([old, entry(selected(10))], at(19)), null);
});
