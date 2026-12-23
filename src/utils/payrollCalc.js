// Payroll math reverse-engineered from the company's live monthly payroll-attendance spreadsheet.
//
// The spreadsheet computes net pay in two steps that net out to a simple rule: Worked Days gives
// a 0.5-day credit for every Half Day mark, then Half Day Deduction claws that same 0.5 back out
// — so a Half Day always nets to zero pay, exactly like an Absent. Only Present, Friday (the
// weekly day off, never stored as a row — see schema.sql), Sick Leave, Annual Leave and Lay Off
// are ever actually paid. Both steps are kept here (rather than collapsing to the equivalent
// one-liner) so the numbers line up column-for-column with their template if anyone spot-checks
// this against it.
//
// Only exceptions get an explicit attendance row in practice — HR marks Sick/Annual Leave, Lay
// Off, Half Day or Absent, but doesn't bother clicking "Present" for every ordinary working day.
// A day with no row at all therefore has to default to Present too, or it silently drops out of
// Worked Days (this used to undercount real worked days, e.g. showing "11/31"). That default only
// applies to a day that has already happened, though — an unmarked day later in an in-progress
// month hasn't been worked yet and must not be paid for.
//
// Holiday (a public/company holiday HR marks explicitly, shown as "HD") is paid in full with no
// deduction, same as Present — kept as its own key rather than folded into Present so reports can
// still show how many of an employee's paid days were an actual holiday versus worked.
const STATUS_KEYS = ["Present", "Sick Leave", "Annual Leave", "Lay Off", "Half Day", "Absent", "Holiday"];

// The daily rate is always gross-monthly-pay ÷ 30, never ÷ the actual 28-31 days in that
// particular calendar month — standard GCC payroll practice (Qatar Labour Law Art. 50's "monthly
// wage ÷ 30" day-rate), used company-wide for every partial-period calculation: a new joiner's
// first part-month, Half Day deductions, etc. Attendance itself is still counted against the real
// calendar (daysInMonth below) since Fridays/leaves have to land on the real date they occurred —
// only the money-per-day conversion uses the fixed 30.
const DAILY_RATE_DIVISOR_DAYS = 30;

function daysInMonth(year, month /* 1-12 */) {
  return new Date(year, month, 0).getDate();
}

function countFridays(year, month) {
  const n = daysInMonth(year, month);
  let count = 0;
  for (let d = 1; d <= n; d++) {
    if (new Date(year, month - 1, d).getDay() === 5) count++;
  }
  return count;
}

function summarizeAttendance(attendanceRows) {
  const counts = { Present: 0, "Sick Leave": 0, "Annual Leave": 0, "Lay Off": 0, "Half Day": 0, Absent: 0, Holiday: 0 };
  attendanceRows.forEach((r) => { if (counts[r.status] != null) counts[r.status]++; });
  return counts;
}

/**
 * @param {number} grossFullPay - sum of the employee's salary components for a full, fully-paid month
 * @param {number} year
 * @param {number} month - 1-12
 * @param {Array<{date:string, status:string}>} attendanceRows - this employee's attendance rows within the month
 * @param {string} [today] - "YYYY-MM-DD", defaults to the real current date; only overridable for tests
 * @param {string} [joinedDate] - "YYYY-MM-DD"; a day before this is unemployed, not unpaid-Friday
 *   or unpaid-Absent — it's simply skipped, the same as a day that hasn't happened yet. Without
 *   this, a new hire's first partial month paid out as if they'd worked since the 1st, since an
 *   unmarked pre-join day looks identical to an unmarked already-elapsed one.
 */
function calcPayroll({ grossFullPay, year, month, attendanceRows, today, joinedDate }) {
  const workingDays = daysInMonth(year, month);
  const todayStr = today || new Date().toISOString().slice(0, 10);
  const byDate = {};
  attendanceRows.forEach((r) => { byDate[r.date] = r.status; });

  const counts = { Present: 0, "Sick Leave": 0, "Annual Leave": 0, "Lay Off": 0, "Half Day": 0, Absent: 0, Holiday: 0 };
  let friday = 0;
  for (let d = 1; d <= workingDays; d++) {
    const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (joinedDate && dateStr < joinedDate) continue;
    const recorded = byDate[dateStr];
    if (recorded) {
      // An explicit record always wins, even on a Friday (e.g. Present for working a Friday,
      // or Sick Leave spanning into one) — only an unmarked Friday falls back to the default.
      if (counts[recorded] != null) counts[recorded]++;
    } else if (dateStr > todayStr) {
      // Hasn't happened yet (only possible in the current/a future month) — not worked, not paid.
    } else if (new Date(year, month - 1, d).getDay() === 5) {
      friday++;
    } else {
      counts.Present++; // unmarked but already-elapsed working day — defaults to Present
    }
  }

  const dailyRate = grossFullPay / DAILY_RATE_DIVISOR_DAYS;
  const workedDays = counts.Present + friday + counts["Sick Leave"] + counts["Annual Leave"] + counts["Lay Off"] + counts["Half Day"] * 0.5 + counts.Holiday;
  const grossSalaryDue = dailyRate * workedDays;
  const halfDayDeduction = dailyRate * counts["Half Day"] * 0.5;
  // A month with 31 (or, with enough paid days, more than 30) worked days would otherwise price
  // out above the employee's actual monthly salary purely because the calendar ran long — e.g. a
  // fully-present 31-day December paying 31/30 of gross. monthCapAdjustment folds that overflow
  // into deductions so Gross Salary Due minus Deductions still lands exactly on Net Salary Due,
  // capped at the full monthly gross, instead of leaving an unexplained gap between the two.
  const monthCapAdjustment = Math.max(0, grossSalaryDue - halfDayDeduction - grossFullPay);
  const deductions = halfDayDeduction + monthCapAdjustment;
  const netSalaryDue = grossSalaryDue - deductions;

  return {
    workingDays, friday,
    present: counts.Present, sickLeave: counts["Sick Leave"], annualLeave: counts["Annual Leave"],
    layOff: counts["Lay Off"], halfDay: counts["Half Day"], absent: counts.Absent, holiday: counts.Holiday,
    dailyRate, workedDays, grossSalaryDue, halfDayDeduction, deductions, netSalaryDue,
  };
}

module.exports = { STATUS_KEYS, daysInMonth, countFridays, summarizeAttendance, calcPayroll };
