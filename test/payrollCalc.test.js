// Locks in the "unmarked day defaults to Present" fix — only exceptions (Sick/Annual Leave, Lay
// Off, Half Day, Absent) ever get an explicit attendance row in practice, so a day with no row at
// all must still count as a paid Present day once it has elapsed. Run with: npm test
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calcPayroll } = require("../src/utils/payrollCalc");

test("completed past month — unmarked non-Friday days default to Present", () => {
  const r = calcPayroll({
    grossFullPay: 3000, year: 2026, month: 11,
    attendanceRows: [
      { date: "2026-11-05", status: "Sick Leave" },
      { date: "2026-11-12", status: "Absent" },
    ],
    today: "2026-12-08",
  });
  // November 2026 has 30 days, 4 Fridays. Only 2 exceptions recorded — everything else defaults
  // to Present, so only the 1 explicit Absent day is unpaid.
  assert.equal(r.present, 24);
  assert.equal(r.friday, 4);
  assert.equal(r.sickLeave, 1);
  assert.equal(r.absent, 1);
  assert.equal(r.workedDays, 29);
  assert.equal(r.workingDays, 30);
});

test("in-progress month — only elapsed days count, future days are neither present nor Friday", () => {
  const r = calcPayroll({ grossFullPay: 3000, year: 2026, month: 12, attendanceRows: [], today: "2026-12-08" });
  // December 1-8, 2026: only Dec 4 is a Friday; the other 7 elapsed days default to Present.
  // Days 9-31 (including 3 more Fridays) haven't happened yet and must not be credited.
  assert.equal(r.present, 7);
  assert.equal(r.friday, 1);
  assert.equal(r.workedDays, 8);
  assert.equal(r.workingDays, 31);
});

test("an explicit record on a Friday overrides the Friday default in both directions", () => {
  const worked = calcPayroll({
    grossFullPay: 3000, year: 2026, month: 11,
    attendanceRows: [{ date: "2026-11-06", status: "Present" }], // a Friday, explicitly marked Present
    today: "2026-12-08",
  });
  assert.equal(worked.friday, 3, "the explicitly-marked Friday must not also be counted as a plain Friday");
  assert.equal(worked.present, 27);
  assert.equal(worked.workedDays, 30);

  const absentOnFriday = calcPayroll({
    grossFullPay: 3000, year: 2026, month: 11,
    attendanceRows: [{ date: "2026-11-06", status: "Absent" }], // a Friday, explicitly marked Absent
    today: "2026-12-08",
  });
  assert.equal(absentOnFriday.friday, 3);
  assert.equal(absentOnFriday.absent, 1);
  assert.equal(absentOnFriday.workedDays, 29, "the explicitly-Absent Friday must not be paid like a normal Friday");
});

test("a mid-month new hire is only paid from their join date, not the 1st", () => {
  const r = calcPayroll({
    grossFullPay: 3000, year: 2026, month: 12, attendanceRows: [],
    today: "2026-12-12", joinedDate: "2026-12-12",
  });
  // Dec 1-11 precede joining — not unpaid-Friday or unpaid-Absent, just not employment yet.
  // Only Dec 12 (today, the join date itself) has elapsed under employment, and it's a Saturday.
  assert.equal(r.present, 1);
  assert.equal(r.friday, 0);
  assert.equal(r.workedDays, 1);
  assert.equal(r.workingDays, 31, "this is a day COUNT for display only — the daily rate below never divides by it");
  // 3000/30 = 100/day, not 3000/31 (≈96.77) — the day rate is always a fixed 30-day month.
  assert.equal(r.dailyRate, 100);
  assert.equal(r.netSalaryDue, 100);
});

test("daily rate is always gross/30, never gross ÷ the actual days in that calendar month", () => {
  const dec = calcPayroll({ grossFullPay: 3000, year: 2026, month: 12, attendanceRows: [], today: "2026-12-01", joinedDate: "2026-12-01" }); // 31-day month
  const nov = calcPayroll({ grossFullPay: 3000, year: 2026, month: 11, attendanceRows: [], today: "2026-11-01", joinedDate: "2026-11-01" }); // 30-day month
  assert.equal(dec.dailyRate, 100);
  assert.equal(nov.dailyRate, 100);
});

test("a fully-present 31-day month is capped at exactly the monthly gross, never 31/30 of it", () => {
  const r = calcPayroll({
    grossFullPay: 3000, year: 2026, month: 12, attendanceRows: [], today: "2027-01-05", // Dec 2026 fully elapsed
  });
  assert.equal(r.workingDays, 31);
  assert.equal(r.workedDays, 31, "every day in December defaulted to Present or counted as a paid Friday");
  assert.equal(r.grossSalaryDue, 3100, "the raw day-rate math alone would overshoot a 31-day month");
  assert.equal(r.deductions, 100, "the overshoot is absorbed as a deduction so Gross - Deductions still equals Net");
  assert.equal(r.netSalaryDue, 3000, "capped at the full monthly salary, exactly what a full month is worth");
});

test("a Half Day inside an otherwise-full 31-day month still nets to exactly one day's pay short", () => {
  const r = calcPayroll({
    grossFullPay: 3000, year: 2026, month: 12,
    attendanceRows: [{ date: "2026-12-15", status: "Half Day" }],
    today: "2027-01-05",
  });
  assert.equal(r.halfDay, 1);
  assert.equal(r.netSalaryDue, 3000, "the month-cap adjustment must not double-count the Half Day's own deduction");
});

test("a Holiday is paid in full, same as Present, with no deduction", () => {
  const r = calcPayroll({
    grossFullPay: 3000, year: 2026, month: 11,
    attendanceRows: [{ date: "2026-11-05", status: "Holiday" }],
    today: "2026-12-08",
  });
  assert.equal(r.holiday, 1);
  assert.equal(r.workedDays, 30, "the Holiday counts as a full paid day, same as every other already-elapsed day this fully-worked month");
  assert.equal(r.deductions, 0);
});
