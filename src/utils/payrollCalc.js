// Payroll math reverse-engineered from the company's live monthly payroll-attendance spreadsheet.
//
// The spreadsheet computes net pay in two steps that net out to a simple rule: Worked Days gives
// a 0.5-day credit for every Half Day mark, then Half Day Deduction claws that same 0.5 back out
// — so a Half Day always nets to zero pay, exactly like an unmarked day or an Absent. Only
// Present, Friday (the weekly day off, never stored as a row — see schema.sql), Sick Leave,
// Annual Leave and Lay Off are ever actually paid. Both steps are kept here (rather than
// collapsing to the equivalent one-liner) so the numbers line up column-for-column with their
// template if anyone spot-checks this against it.
const STATUS_KEYS = ["Present", "Sick Leave", "Annual Leave", "Lay Off", "Half Day", "Absent"];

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
  const counts = { Present: 0, "Sick Leave": 0, "Annual Leave": 0, "Lay Off": 0, "Half Day": 0, Absent: 0 };
  attendanceRows.forEach((r) => { if (counts[r.status] != null) counts[r.status]++; });
  return counts;
}

/**
 * @param {number} grossFullPay - sum of the employee's salary components for a full, fully-paid month
 * @param {number} year
 * @param {number} month - 1-12
 * @param {Array<{status:string}>} attendanceRows - this employee's attendance rows within the month
 */
function calcPayroll({ grossFullPay, year, month, attendanceRows }) {
  const workingDays = daysInMonth(year, month);
  const friday = countFridays(year, month);
  const counts = summarizeAttendance(attendanceRows);
  const dailyRate = workingDays > 0 ? grossFullPay / workingDays : 0;

  const workedDays = counts.Present + friday + counts["Sick Leave"] + counts["Annual Leave"] + counts["Lay Off"] + counts["Half Day"] * 0.5;
  const grossSalaryDue = dailyRate * workedDays;
  const halfDayDeduction = dailyRate * counts["Half Day"] * 0.5;
  const deductions = halfDayDeduction;
  const netSalaryDue = grossSalaryDue - deductions;

  return {
    workingDays, friday,
    present: counts.Present, sickLeave: counts["Sick Leave"], annualLeave: counts["Annual Leave"],
    layOff: counts["Lay Off"], halfDay: counts["Half Day"], absent: counts.Absent,
    dailyRate, workedDays, grossSalaryDue, halfDayDeduction, deductions, netSalaryDue,
  };
}

module.exports = { STATUS_KEYS, daysInMonth, countFridays, summarizeAttendance, calcPayroll };
