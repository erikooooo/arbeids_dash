import test from "node:test";
import assert from "node:assert/strict";
import { calculateShift, parseDateFromLine, parseShifts, summarizeByMonth } from "../docs/app.js";

test("parses Norwegian numeric, written and ISO dates", () => {
  assert.equal(parseDateFromLine("Vakt 05.12", 2026), "2026-12-05");
  assert.equal(parseDateFromLine("5. desember 2026", 2025), "2026-12-05");
  assert.equal(parseDateFromLine("2026-12-05", 2025), "2026-12-05");
});

test("parses a shift across midnight and removes duplicate shifts", () => {
  const shifts = parseShifts("5. des 22:00 - 06:00\n5. des 22:00–06:00", 2026);
  assert.deepEqual(shifts, [{
    date: "2026-12-05", start: "22:00", end: "06:00", overtime: false,
  }]);
});

test("uses 501500 / 1950 for an ordinary weekday shift", () => {
  const result = calculateShift({
    date: "2026-12-07", start: "08:00", end: "12:00", overtime: false,
  });
  assert.equal(result.hours, 4);
  assert.equal(result.basePay, 1028.72);
  assert.equal(result.gross, 1028.72);
});

test("pays evening and weekend supplements for their respective hours", () => {
  const result = calculateShift({
    date: "2026-12-05", start: "16:00", end: "18:00", overtime: false,
  });
  assert.equal(result.hours, 2);
  assert.equal(result.weekend, 2);
  assert.equal(result.evening, 1);
  assert.equal(result.gross, 763.23);
});

test("marks manually selected Sunday overtime as 100 percent", () => {
  const result = calculateShift({
    date: "2026-12-06", start: "08:00", end: "10:00", overtime: true,
  });
  assert.equal(result.overtime100, 2);
  assert.equal(result.overtime50, 0);
  assert.equal(result.gross, 1028.72);
});

test("adds the holiday premium during the Easter holiday period", () => {
  const result = calculateShift({
    date: "2026-04-03", start: "08:00", end: "09:00", overtime: false,
  });
  assert.equal(result.holiday, 1);
  assert.equal(result.gross, 600.09);
});

test("uses 50 percent overtime for a weekday daytime shift", () => {
  const result = calculateShift({
    date: "2026-12-07", start: "08:00", end: "10:00", overtime: true,
  });
  assert.equal(result.overtime50, 2);
  assert.equal(result.overtime100, 0);
  assert.equal(result.gross, 771.54);
});

test("summarizes monthly gross and estimated deductions", () => {
  const [summary] = summarizeByMonth([
    { date: "2026-12-07", start: "08:00", end: "12:00", overtime: false },
  ]);
  assert.equal(summary.month, "2026-12");
  assert.equal(summary.gross, 1028.72);
  assert.equal(summary.pension, -21);
  assert.equal(summary.tax, -302);
  assert.equal(summary.netEstimate, 705.72);
});
