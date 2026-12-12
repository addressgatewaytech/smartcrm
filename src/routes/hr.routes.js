const express = require("express");
const crypto = require("crypto");
const { query } = require("../config/db");
const { requireAuth } = require("../middleware/auth");
const { requireRole, isAdminLike } = require("../middleware/roles");
const { nextId, today } = require("../utils/helpers");
const { requireRoleOrApprovalTypeDesignation, approverAudience } = require("../utils/designationApproval");
const { toQatarTime, OFFICE_START_HOUR, OFFICE_END_HOUR } = require("../utils/officeHours");
const { calcPayroll } = require("../utils/payrollCalc");
const { buildPayrollWorkbook } = require("../utils/payrollExcel");
const { generateEmployeeOnboardingPdf } = require("../utils/employeeOnboardingPdf");
const { sendMail } = require("../utils/mailer");

const router = express.Router();
router.use(requireAuth);
const isHrAdmin = (roles) => isAdminLike(roles) || roles.includes("hr");

// Qatar-local (not server-local) date/time strings — attendance is inherently about which Qatar
// calendar day someone showed up on, and the server process's own timezone shouldn't matter.
function qatarDateTimeParts(d = new Date()) {
  const q = toQatarTime(d);
  const pad = (n) => String(n).padStart(2, "0");
  return {
    date: `${q.getUTCFullYear()}-${pad(q.getUTCMonth() + 1)}-${pad(q.getUTCDate())}`,
    time: `${pad(q.getUTCHours())}:${pad(q.getUTCMinutes())}:${pad(q.getUTCSeconds())}`,
  };
}

// --- Attendance --------------------------------------------------------------------------
router.post("/attendance/mark", requireRole(["admin_like", "hr"]), async (req, res) => {
  const { userId, date, status } = req.body;
  await query(
    `INSERT INTO attendance (id, user_id, date, status, marked_by) VALUES (?,?,?,?,?)
     ON DUPLICATE KEY UPDATE status = VALUES(status), marked_by = VALUES(marked_by)`,
    [nextId("ATT"), userId, date || today(), status, req.user.id]
  );
  res.json({ ok: true });
});

// --- Employee self-service sign in / sign out --------------------------------------------
router.post("/attendance/sign-in", async (req, res) => {
  const { date, time } = qatarDateTimeParts();
  const [existing] = await query("SELECT in_time FROM attendance WHERE user_id = ? AND date = ?", [req.user.id, date]);
  if (existing?.in_time) return res.status(400).json({ error: `Already signed in today at ${existing.in_time}` });
  await query(
    `INSERT INTO attendance (id, user_id, date, status, in_time, marked_by) VALUES (?,?,?, 'Present', ?, ?)
     ON DUPLICATE KEY UPDATE status='Present', in_time=VALUES(in_time), marked_by=VALUES(marked_by)`,
    [nextId("ATT"), req.user.id, date, time, req.user.id]
  );
  res.json({ ok: true, date, time });
});

router.post("/attendance/sign-out", async (req, res) => {
  const { date, time } = qatarDateTimeParts();
  const [existing] = await query("SELECT in_time, out_time FROM attendance WHERE user_id = ? AND date = ?", [req.user.id, date]);
  if (!existing?.in_time) return res.status(400).json({ error: "You haven't signed in today yet" });
  if (existing.out_time) return res.status(400).json({ error: `Already signed out today at ${existing.out_time}` });
  await query("UPDATE attendance SET out_time = ? WHERE user_id = ? AND date = ?", [time, req.user.id, date]);
  res.json({ ok: true, date, time });
});

router.get("/attendance/me/today", async (req, res) => {
  const { date } = qatarDateTimeParts();
  const [row] = await query("SELECT * FROM attendance WHERE user_id = ? AND date = ?", [req.user.id, date]);
  res.json(row || null);
});

// Monthly/date-ranged hours summary — computed here (not loaded fully into client state, unlike
// most other reports in this app) since attendance rows can span a long history. Self-service for
// a plain employee (always their own data); admin/hr can pass ?userId= for one person, or omit it
// for every active user's summary (used by the Attendance / Employee Productivity reports).
router.get("/attendance/summary", async (req, res) => {
  const { from, to, userId } = req.query;
  const isAdmin = isHrAdmin(req.user.roles);
  const fromDate = from || "1970-01-01";
  const toDate = to || "2999-12-31";
  const toMinutes = (t) => {
    if (!t) return null;
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  const summarize = async (uid) => {
    const rows = await query("SELECT * FROM attendance WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date", [uid, fromDate, toDate]);
    let totalMinutes = 0, lateCount = 0, earlyCount = 0, presentDays = 0;
    const days = rows.map((r) => {
      const inMin = toMinutes(r.in_time);
      const outMin = toMinutes(r.out_time);
      const workedMinutes = inMin != null && outMin != null && outMin > inMin ? outMin - inMin : 0;
      const late = inMin != null && inMin > OFFICE_START_HOUR * 60;
      const early = outMin != null && outMin < OFFICE_END_HOUR * 60;
      if (r.status === "Present") presentDays++;
      if (late) lateCount++;
      if (early) earlyCount++;
      totalMinutes += workedMinutes;
      return { ...r, workedMinutes, late, early };
    });
    return { userId: uid, days, totalMinutes, totalHours: +(totalMinutes / 60).toFixed(1), presentDays, lateCount, earlyCount };
  };
  if (userId || !isAdmin) {
    return res.json(await summarize(isAdmin && userId ? userId : req.user.id));
  }
  const users = await query("SELECT id FROM users WHERE active = 1");
  res.json(await Promise.all(users.map((u) => summarize(u.id))));
});

router.get("/attendance/:userId", async (req, res) => {
  const { from, to } = req.query;
  const rows = await query("SELECT * FROM attendance WHERE user_id = ? AND date BETWEEN ? AND ? ORDER BY date", [req.params.userId, from || "1970-01-01", to || "2999-12-31"]);
  res.json(rows);
});

// --- Leave requests ------------------------------------------------------------------------
router.get("/leave-requests", async (req, res) => {
  const isAdmin = isHrAdmin(req.user.roles);
  const rows = isAdmin
    ? await query("SELECT * FROM leave_requests ORDER BY requested_at DESC")
    : await query("SELECT * FROM leave_requests WHERE user_id = ? ORDER BY requested_at DESC", [req.user.id]);
  res.json(rows);
});

router.post("/leave-requests", async (req, res) => {
  const b = req.body;
  const id = nextId("LV");
  await query("INSERT INTO leave_requests (id, user_id, type, start_date, end_date, reason) VALUES (?,?,?,?,?,?)",
    [id, req.user.id, b.type, b.startDate, b.endDate, b.reason || null]);
  const audience = await approverAudience("leave_request", ["super_admin", "admin", "admin_exec", "hr"]);
  await query("INSERT INTO notifications (id, type, title, body, audience) VALUES (?, 'approval', ?, ?, ?)",
    [nextId("NT"), "Leave request submitted", `${req.user.id} requested ${b.type} leave (${b.startDate} to ${b.endDate}).`, JSON.stringify(audience)]);
  res.status(201).json({ id });
});

router.post("/leave-requests/:id/decide", requireRoleOrApprovalTypeDesignation(["admin_like", "hr"], "leave_request"), async (req, res) => {
  const { status } = req.body; // Approved | Rejected
  await query("UPDATE leave_requests SET status = ?, decided_by = ? WHERE id = ?", [status, req.user.id, req.params.id]);
  res.json({ ok: true });
});

router.delete("/leave-requests/:id", async (req, res) => {
  const [r] = await query("SELECT user_id, status FROM leave_requests WHERE id = ?", [req.params.id]);
  const isAdmin = isHrAdmin(req.user.roles);
  if (!isAdmin && (r.user_id !== req.user.id || r.status !== "Pending")) return res.status(403).json({ error: "Not allowed" });
  await query("DELETE FROM leave_requests WHERE id = ?", [req.params.id]);
  res.json({ ok: true });
});

// --- Punch (attendance correction) requests ------------------------------------------------
// Business rules enforced here, server-side (not just UI validation):
//  1. Max 3 requests per employee per calendar month.
//  2. Must be submitted by 11:30 the day AFTER the missed-punch date.
router.post("/punch-requests", async (req, res) => {
  const { date, inTime, outTime, reason } = req.body;
  if (!reason?.trim()) return res.status(400).json({ error: "A reason is required" });

  const deadline = new Date(date);
  deadline.setDate(deadline.getDate() + 1);
  deadline.setHours(11, 30, 0, 0);
  if (new Date() > deadline) return res.status(400).json({ error: "Too late to request for this date — the window closed at 11:30 AM the next day." });
  if (new Date(date) > new Date(today())) return res.status(400).json({ error: "Cannot request a correction for a future date." });

  // DATE_FORMAT()'s result collation doesn't always match the connection's (this host's MySQL
  // throws "Illegal mix of collations" without the explicit COLLATE here) — every punch-request
  // submission was failing because of this before it even got to the monthly-limit check.
  const monthPrefix = today().slice(0, 7); // YYYY-MM
  const [{ cnt }] = await query("SELECT COUNT(*) AS cnt FROM punch_requests WHERE user_id = ? AND DATE_FORMAT(requested_at, '%Y-%m') COLLATE utf8mb4_unicode_ci = ?", [req.user.id, monthPrefix]);
  if (cnt >= 3) return res.status(400).json({ error: "You've used all 3 punch correction requests allowed this month." });

  const id = nextId("PR");
  await query("INSERT INTO punch_requests (id, user_id, date, in_time, out_time, reason) VALUES (?,?,?,?,?,?)", [id, req.user.id, date, inTime || null, outTime || null, reason]);
  const audience = await approverAudience("punch_request", ["super_admin", "admin", "admin_exec", "hr"]);
  await query("INSERT INTO notifications (id, type, title, body, audience) VALUES (?, 'approval', ?, ?, ?)",
    [nextId("NT"), "Punch correction request submitted", `${req.user.id} requested a punch correction for ${date}.`, JSON.stringify(audience)]);
  res.status(201).json({ id });
});

router.get("/punch-requests", async (req, res) => {
  const isAdmin = isHrAdmin(req.user.roles);
  const rows = isAdmin
    ? await query("SELECT * FROM punch_requests ORDER BY requested_at DESC")
    : await query("SELECT * FROM punch_requests WHERE user_id = ? ORDER BY requested_at DESC", [req.user.id]);
  res.json(rows);
});

router.post("/punch-requests/:id/decide", requireRoleOrApprovalTypeDesignation(["admin_like", "hr"], "punch_request"), async (req, res) => {
  const { status } = req.body; // Approved | Rejected
  await query("UPDATE punch_requests SET status = ?, decided_by = ? WHERE id = ?", [status, req.user.id, req.params.id]);

  if (status === "Approved") {
    const [r] = await query("SELECT * FROM punch_requests WHERE id = ?", [req.params.id]);
    await query(
      `INSERT INTO attendance (id, user_id, date, status, in_time, out_time, marked_by) VALUES (?,?,?, 'Present', ?, ?, ?)
       ON DUPLICATE KEY UPDATE status='Present', in_time=VALUES(in_time), out_time=VALUES(out_time), marked_by=VALUES(marked_by)`,
      [nextId("ATT"), r.user_id, r.date, r.in_time, r.out_time, req.user.id]
    );
  }
  res.json({ ok: true });
});

router.delete("/punch-requests/:id", async (req, res) => {
  const [r] = await query("SELECT user_id, status FROM punch_requests WHERE id = ?", [req.params.id]);
  const isAdmin = isHrAdmin(req.user.roles);
  if (!isAdmin && (r.user_id !== req.user.id || r.status !== "Pending")) return res.status(403).json({ error: "Not allowed" });
  await query("DELETE FROM punch_requests WHERE id = ?", [req.params.id]);
  res.json({ ok: true });
});

// --- Employee salary & monthly payroll ------------------------------------------------------
// Deliberately admin_like only, NOT isHrAdmin — salary is more sensitive than the attendance/leave
// data HR normally handles in this router, so the "hr" role gets no access here at all.
// ?status=resigned lists deactivated employees' last-known salary structure instead of active
// staff's — read-only reference for payroll history, not wired to editing or monthly calc.
router.get("/salary", requireRole(["admin_like"]), async (req, res) => {
  const resigned = req.query.status === "resigned";
  const rows = await query(
    `SELECT u.id AS user_id, u.name, u.emp_code, u.designation, u.qid_type,
            s.basic_salary, s.hra, s.transport, s.food_allowance, s.other_allowance, s.updated_at
     FROM users u LEFT JOIN employee_salary s ON s.user_id = u.id
     WHERE u.active = ? AND u.list_as_employee = 1 ORDER BY u.name`,
    [resigned ? 0 : 1]
  );
  res.json(rows);
});

router.patch("/salary/:userId", requireRole(["admin_like"]), async (req, res) => {
  const { basicSalary, hra, transport, foodAllowance, otherAllowance } = req.body;
  await query(
    `INSERT INTO employee_salary (user_id, basic_salary, hra, transport, food_allowance, other_allowance, updated_by)
     VALUES (?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE basic_salary=VALUES(basic_salary), hra=VALUES(hra), transport=VALUES(transport),
       food_allowance=VALUES(food_allowance), other_allowance=VALUES(other_allowance), updated_by=VALUES(updated_by)`,
    [req.params.userId, basicSalary || 0, hra || 0, transport || 0, foodAllowance || 0, otherAllowance || 0, req.user.id]
  );
  res.json({ ok: true });
});

async function monthlyPayroll(month) {
  const [year, mon] = month.split("-").map(Number);
  const from = `${month}-01`;
  const to = `${month}-${String(new Date(year, mon, 0).getDate()).padStart(2, "0")}`;
  const employees = await query(
    `SELECT u.id AS user_id, u.name, u.emp_code, u.designation, u.qid_type, u.joined_date,
            s.basic_salary, s.hra, s.transport, s.food_allowance, s.other_allowance
     FROM users u LEFT JOIN employee_salary s ON s.user_id = u.id
     WHERE u.active = 1 AND u.list_as_employee = 1 AND u.payroll_exempt = 0
       AND (u.joined_date IS NULL OR u.joined_date <= ?)
     ORDER BY u.name`,
    [to]
  );
  const attendanceRows = await query("SELECT user_id, date, status FROM attendance WHERE date BETWEEN ? AND ?", [from, to]);
  const payroll = employees.map((e) => {
    const basicSalary = Number(e.basic_salary || 0), hra = Number(e.hra || 0), transport = Number(e.transport || 0),
      foodAllowance = Number(e.food_allowance || 0), otherAllowance = Number(e.other_allowance || 0);
    const grossFullPay = basicSalary + hra + transport + foodAllowance + otherAllowance;
    const ownRows = attendanceRows.filter((a) => a.user_id === e.user_id);
    const calc = calcPayroll({ grossFullPay, year, month: mon, attendanceRows: ownRows, joinedDate: e.joined_date });
    return {
      userId: e.user_id, name: e.name, empCode: e.emp_code, designation: e.designation, sponsor: e.qid_type,
      basicSalary, hra, transport, foodAllowance, otherAllowance, grossFullPay, ...calc,
    };
  });
  return { payroll, attendanceRows };
}

router.get("/payroll", requireRole(["admin_like"]), async (req, res) => {
  const month = req.query.month || today().slice(0, 7);
  const { payroll } = await monthlyPayroll(month);
  res.json(payroll);
});

router.get("/payroll/excel", requireRole(["admin_like"]), async (req, res) => {
  const month = req.query.month || today().slice(0, 7);
  const { payroll, attendanceRows } = await monthlyPayroll(month);
  const buffer = buildPayrollWorkbook(month, payroll, attendanceRows);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="Payroll-${month}.xlsx"`);
  res.send(buffer);
});

// --- Employee Onboarding (digital "Employee Details Form") -------------------------------------
// One row per employee (like employee_salary above). Wire format is snake_case end-to-end — same
// precedent as /salary and /payroll above: this is a self-contained, locally-fetched admin-ish
// feature, not part of the app's global store/mappers, so it doesn't need a camelCase translation
// layer. The column list below drives both the save (INSERT...ON DUPLICATE KEY UPDATE) and the
// blank-row default used by GET /onboarding/me on first access.
const ONBOARDING_COLUMNS = [
  "first_name", "middle_name", "last_name", "father_name", "mother_name", "religion", "gender",
  "marital_status", "pregnant", "spouse_name", "spouse_dob", "mother_maiden_name",
  "passport_number", "passport_issue_date", "passport_issue_place", "passport_expiry_date",
  "visa_status", "visa_sponsorship", "noc_available", "resident_visa_no", "resident_visa_expiry",
  "qatar_address", "qatar_po_box", "qatar_telephone",
  "home_address", "home_city", "home_zip", "home_po_box", "home_country", "home_tele_mobile",
  "dependents", "education", "languages", "computer_skills", "training", "emergency_contacts", "references_json",
  "criminal_charges", "criminal_charges_detail", "relocation_objection", "relocation_reason",
  "reference_check_consent", "relatives_at_company", "relatives_detail",
];
const ONBOARDING_JSON_COLUMNS = new Set(["dependents", "education", "languages", "computer_skills", "training", "emergency_contacts", "references_json"]);

function onboardingParams(b) {
  return ONBOARDING_COLUMNS.map((col) => {
    const v = b[col];
    if (ONBOARDING_JSON_COLUMNS.has(col)) return JSON.stringify(Array.isArray(v) ? v : []);
    return v === undefined ? null : v;
  });
}

async function saveOnboarding(userId, body) {
  const cols = ["user_id", ...ONBOARDING_COLUMNS];
  const placeholders = cols.map(() => "?").join(",");
  const updateClause = ONBOARDING_COLUMNS.map((c) => `${c}=VALUES(${c})`).join(", ");
  await query(
    `INSERT INTO employee_onboarding (${cols.join(",")}) VALUES (${placeholders})
     ON DUPLICATE KEY UPDATE ${updateClause}`,
    [userId, ...onboardingParams(body)]
  );
}

router.get("/onboarding/me", async (req, res) => {
  const [row] = await query("SELECT * FROM employee_onboarding WHERE user_id = ?", [req.user.id]);
  res.json(row || { user_id: req.user.id, status: "Draft" });
});

router.patch("/onboarding/me", async (req, res) => {
  const [existing] = await query("SELECT status FROM employee_onboarding WHERE user_id = ?", [req.user.id]);
  if (existing && !["Draft", "Rejected"].includes(existing.status)) {
    return res.status(400).json({ error: "This form can't be edited once submitted." });
  }
  await saveOnboarding(req.user.id, req.body);
  res.json({ ok: true });
});

router.post("/onboarding/me/submit", async (req, res) => {
  const [existing] = await query("SELECT status FROM employee_onboarding WHERE user_id = ?", [req.user.id]);
  if (existing && !["Draft", "Rejected"].includes(existing.status)) {
    return res.status(400).json({ error: "This form has already been submitted." });
  }
  await query(
    `UPDATE employee_onboarding SET status='Submitted', submitted_at=NOW(), decided_by=NULL, decided_at=NULL, rejection_reason=NULL WHERE user_id = ?`,
    [req.user.id]
  );
  const audience = await approverAudience("employee_onboarding", ["super_admin", "admin", "admin_exec", "hr"]);
  await query("INSERT INTO notifications (id, type, title, body, audience) VALUES (?, 'approval', ?, ?, ?)",
    [nextId("NT"), "Onboarding form submitted", `${req.user.id} submitted their Employee Details Form for review.`, JSON.stringify(audience)]);
  res.json({ ok: true });
});

router.get("/onboarding", requireRole(["admin_like", "hr"]), async (req, res) => {
  const rows = await query(
    `SELECT u.id AS user_id, u.name, u.emp_code, u.designation, eo.status, eo.submitted_at, eo.decided_at
     FROM users u LEFT JOIN employee_onboarding eo ON eo.user_id = u.id
     WHERE u.active = 1 AND u.list_as_employee = 1 ORDER BY u.name`
  );
  res.json(rows);
});

router.get("/onboarding/:userId", requireRole(["admin_like", "hr"]), async (req, res) => {
  const [row] = await query("SELECT * FROM employee_onboarding WHERE user_id = ?", [req.params.userId]);
  res.json(row || { user_id: req.params.userId, status: "Draft" });
});

router.patch("/onboarding/:userId", requireRole(["admin_like", "hr"]), async (req, res) => {
  await saveOnboarding(req.params.userId, req.body);
  res.json({ ok: true });
});

router.post("/onboarding/:userId/decide", requireRoleOrApprovalTypeDesignation(["admin_like", "hr"], "employee_onboarding"), async (req, res) => {
  const { status, rejectionReason } = req.body; // Approved | Rejected
  await query(
    "UPDATE employee_onboarding SET status=?, decided_by=?, decided_at=NOW(), rejection_reason=? WHERE user_id=?",
    [status, req.user.id, status === "Rejected" ? (rejectionReason || null) : null, req.params.userId]
  );
  res.json({ ok: true });
});

router.get("/onboarding/:userId/pdf", async (req, res) => {
  const isAdmin = isHrAdmin(req.user.roles);
  if (!isAdmin && req.user.id !== req.params.userId) return res.status(403).json({ error: "Not allowed" });
  const [form] = await query("SELECT * FROM employee_onboarding WHERE user_id = ?", [req.params.userId]);
  if (!form || form.status !== "Approved") return res.status(400).json({ error: "This form hasn't been approved yet." });
  const [emp] = await query("SELECT name, emp_code, designation, photo_data, photo_mime FROM users WHERE id = ?", [req.params.userId]);
  generateEmployeeOnboardingPdf(form, emp, res);
});

// Lets admin/HR invite a brand-new hire to fill in their own Employee Details Form before they
// have (or need) CRM login credentials — a random per-employee token, same pattern as
// onboarding_forms.token for the customer-facing form. Ensures a (blank, if new) row exists first
// so the token has somewhere to live; reuses the existing token on repeat calls rather than
// invalidating a link already sent out.
async function ensureInviteToken(userId) {
  await query("INSERT IGNORE INTO employee_onboarding (user_id) VALUES (?)", [userId]);
  let [row] = await query("SELECT invite_token FROM employee_onboarding WHERE user_id = ?", [userId]);
  if (!row.invite_token) {
    const token = crypto.randomBytes(24).toString("hex");
    await query("UPDATE employee_onboarding SET invite_token = ? WHERE user_id = ?", [token, userId]);
    row = { invite_token: token };
  }
  return row.invite_token;
}

router.post("/onboarding/:userId/invite", requireRole(["admin_like", "hr"]), async (req, res) => {
  const [emp] = await query("SELECT id FROM users WHERE id = ?", [req.params.userId]);
  if (!emp) return res.status(404).json({ error: "Not found" });
  const token = await ensureInviteToken(req.params.userId);
  const url = `${req.protocol}://${req.get("host")}/employee-invite/${token}`;
  res.json({ token, url });
});

router.post("/onboarding/:userId/invite/email", requireRole(["admin_like", "hr"]), async (req, res) => {
  const [emp] = await query("SELECT name, email FROM users WHERE id = ?", [req.params.userId]);
  if (!emp) return res.status(404).json({ error: "Not found" });
  if (!emp.email) return res.status(400).json({ error: "This employee has no email address on file." });
  const token = await ensureInviteToken(req.params.userId);
  const url = `${req.protocol}://${req.get("host")}/employee-invite/${token}`;
  await sendMail({
    to: emp.email,
    subject: "Address Gateway — Complete your Employee Details Form",
    text: `Hi ${emp.name},\n\nPlease complete your Employee Details Form using the link below:\n\n${url}\n\nNo login is required — just fill in your details and submit. If you have any trouble, contact HR.`,
    critical: true, // an onboarding invite isn't optional notification noise — it's the only way this employee can reach the form
  });
  res.json({ ok: true, url });
});

module.exports = router;
