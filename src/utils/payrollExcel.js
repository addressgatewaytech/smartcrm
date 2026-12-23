// Builds the monthly payroll workbook in the same two-sheet layout as the company's existing
// "PAYROLL <Month> <Year>" template, so HR can keep using the file the way they already do.
const XLSX = require("xlsx");
const { daysInMonth, countFridays } = require("./payrollCalc");

const STATUS_CODE = { Present: "P", "Sick Leave": "SL", "Annual Leave": "A.Leave", "Lay Off": "Lay Off", "Half Day": "HF", Absent: "A", Holiday: "HD" };

const money = (n) => Math.round((Number(n) || 0) * 100) / 100;

/**
 * @param {string} month - "YYYY-MM"
 * @param {Array} payroll - rows from the /hr/payroll calc, one per employee
 * @param {Array<{user_id:string, date:string, status:string}>} attendanceRows - every attendance row in the month, all employees
 */
function buildPayrollWorkbook(month, payroll, attendanceRows) {
  const [year, mon] = month.split("-").map(Number);
  const monthName = new Date(year, mon - 1, 1).toLocaleString("en-US", { month: "long" });
  const totalDays = daysInMonth(year, mon);
  const friday = countFridays(year, mon);

  const payrollHeader = ["Serial #", "Staff File #", "Employee Name", "Job Title", "Sponsored by",
    "Basic Salary", "HRA", "Transp.", "Food Allow", "Other Allow", "Gross Full Pay", "Full Pay",
    "Working Days", "Worked Days", "Gross Salary Due", "Half Days (HF)", "Half Day Deduction", "Deductions", "Net Salary Due"];
  const payrollRows = payroll.map((p, i) => [
    i + 1, p.empCode || "", p.name, p.designation || "", p.sponsor || "",
    money(p.basicSalary), money(p.hra), money(p.transport), money(p.foodAllowance), money(p.otherAllowance),
    money(p.grossFullPay), money(p.grossFullPay),
    p.workingDays, p.workedDays, money(p.grossSalaryDue), p.halfDay, money(p.halfDayDeduction), money(p.deductions), money(p.netSalaryDue),
  ]);

  const attHeader = ["Serial #", "Staff File #", "Employee Name", "Job Title",
    ...Array.from({ length: totalDays }, (_, d) => d + 1),
    "Present", "Friday", "Sick Leave", "Annual Leave", "Lay Off", "Half Day", "Absent", "Holiday", "Total"];
  const attRows = payroll.map((p, i) => {
    const byDate = {};
    attendanceRows.filter((a) => a.user_id === p.userId).forEach((a) => { byDate[a.date] = a.status; });
    const dayCells = Array.from({ length: totalDays }, (_, d) => {
      const day = d + 1;
      const dateStr = `${month}-${String(day).padStart(2, "0")}`;
      if (new Date(year, mon - 1, day).getDay() === 5) return "F";
      const status = byDate[dateStr];
      return status ? (STATUS_CODE[status] || status) : "";
    });
    return [i + 1, p.empCode || "", p.name, p.designation || "", ...dayCells,
      p.present, friday, p.sickLeave, p.annualLeave, p.layOff, p.halfDay, p.absent, p.holiday,
      p.present + friday + p.sickLeave + p.annualLeave + p.layOff + p.halfDay + p.absent + p.holiday];
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([payrollHeader, ...payrollRows]), `PAYROLL ${monthName} ${year}`.slice(0, 31));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([attHeader, ...attRows]), "Payroll Attendance");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

module.exports = { buildPayrollWorkbook };
