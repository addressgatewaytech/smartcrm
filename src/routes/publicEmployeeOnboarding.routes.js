// Unauthenticated counterpart of the Employee Onboarding routes in hr.routes.js — reached via a
// random per-employee invite token (src/routes/hr.routes.js's ensureInviteToken), never by user id,
// so guessing a neighboring employee's form isn't feasible. Lets a brand-new hire fill in their
// own Employee Details Form before they have (or need) CRM login credentials. Input here is
// untrusted (comes straight from a browser with no auth), so every field is capped/typed before
// it's persisted — same reasoning as publicOnboarding.routes.js for the customer-facing form.
const express = require("express");
const { query } = require("../config/db");
const { nextId } = require("../utils/helpers");
const { approverAudience } = require("../utils/designationApproval");

const router = express.Router();

const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const pick = (v, allowed) => (allowed.includes(v) ? v : null);
const YES_NO = ["Yes", "No"];
const LEVEL3 = ["Fair", "Good", "Excellent"];
const SKILL_LEVEL = ["Fair", "Proficient", "Highly Proficient"];

function sanitizeRows(arr, max, rowSanitizer) {
  return (Array.isArray(arr) ? arr : []).slice(0, max).map(rowSanitizer);
}

const FIELD_SANITIZERS = {
  first_name: (v) => str(v, 100), middle_name: (v) => str(v, 100), last_name: (v) => str(v, 100),
  father_name: (v) => str(v, 150), mother_name: (v) => str(v, 150), religion: (v) => str(v, 50),
  gender: (v) => pick(v, ["Male", "Female"]), marital_status: (v) => pick(v, ["Single", "Married"]),
  pregnant: (v) => pick(v, YES_NO), spouse_name: (v) => str(v, 150), spouse_dob: (v) => str(v, 10),
  mother_maiden_name: (v) => str(v, 150),
  passport_number: (v) => str(v, 50), passport_issue_date: (v) => str(v, 10), passport_issue_place: (v) => str(v, 100),
  passport_expiry_date: (v) => str(v, 10), visa_status: (v) => pick(v, ["Visit/Tourist", "Resident"]),
  visa_sponsorship: (v) => str(v, 100), noc_available: (v) => pick(v, YES_NO),
  resident_visa_no: (v) => str(v, 50), resident_visa_expiry: (v) => str(v, 10),
  qatar_address: (v) => str(v, 255), qatar_po_box: (v) => str(v, 50), qatar_telephone: (v) => str(v, 30),
  home_address: (v) => str(v, 255), home_city: (v) => str(v, 100), home_zip: (v) => str(v, 20),
  home_po_box: (v) => str(v, 50), home_country: (v) => str(v, 100), home_tele_mobile: (v) => str(v, 30),
  dependents: (v) => sanitizeRows(v, 15, (r) => ({
    name: str(r?.name, 150), relationship: str(r?.relationship, 80), dob: str(r?.dob, 10), occupation: str(r?.occupation, 100),
  })),
  education: (v) => sanitizeRows(v, 10, (r) => ({
    school: str(r?.school, 200), placeCountry: str(r?.placeCountry, 150), fromYear: str(r?.fromYear, 10),
    toYear: str(r?.toYear, 10), certificate: str(r?.certificate, 150), specialization: str(r?.specialization, 150),
  })),
  languages: (v) => sanitizeRows(v, 10, (r) => ({
    language: str(r?.language, 50), understand: pick(r?.understand, LEVEL3), write: pick(r?.write, LEVEL3), speak: pick(r?.speak, LEVEL3),
  })),
  computer_skills: (v) => sanitizeRows(v, 15, (r) => ({ program: str(r?.program, 100), level: pick(r?.level, SKILL_LEVEL) })),
  training: (v) => sanitizeRows(v, 10, (r) => ({
    course: str(r?.course, 150), conductedBy: str(r?.conductedBy, 150), fromDate: str(r?.fromDate, 10),
    toDate: str(r?.toDate, 10), description: str(r?.description, 300),
  })),
  emergency_contacts: (v) => sanitizeRows(v, 10, (r) => ({
    name: str(r?.name, 150), relationship: str(r?.relationship, 80), address: str(r?.address, 255), contactNumber: str(r?.contactNumber, 30),
  })),
  references_json: (v) => sanitizeRows(v, 10, (r) => ({
    name: str(r?.name, 150), contactNo: str(r?.contactNo, 30), email: str(r?.email, 190), relationship: str(r?.relationship, 80),
  })),
  criminal_charges: (v) => pick(v, YES_NO), criminal_charges_detail: (v) => str(v, 2000),
  relocation_objection: (v) => pick(v, YES_NO), relocation_reason: (v) => str(v, 2000),
  reference_check_consent: (v) => pick(v, YES_NO), relatives_at_company: (v) => pick(v, YES_NO),
  relatives_detail: (v) => str(v, 2000),
};
const ONBOARDING_COLUMNS = Object.keys(FIELD_SANITIZERS);
const JSON_COLUMNS = new Set(["dependents", "education", "languages", "computer_skills", "training", "emergency_contacts", "references_json"]);

function sanitizeBody(body) {
  const out = {};
  for (const col of ONBOARDING_COLUMNS) out[col] = FIELD_SANITIZERS[col](body?.[col]);
  return out;
}

router.get("/:token", async (req, res) => {
  const [row] = await query(
    `SELECT eo.*, u.name AS employee_name FROM employee_onboarding eo JOIN users u ON u.id = eo.user_id WHERE eo.invite_token = ?`,
    [req.params.token]
  );
  if (!row) return res.status(404).json({ error: "This invite link is invalid." });
  res.json(row);
});

router.patch("/:token", async (req, res) => {
  const [row] = await query("SELECT user_id, status FROM employee_onboarding WHERE invite_token = ?", [req.params.token]);
  if (!row) return res.status(404).json({ error: "This invite link is invalid." });
  if (!["Draft", "Rejected"].includes(row.status)) return res.status(400).json({ error: "This form can't be edited once submitted." });
  const clean = sanitizeBody(req.body);
  const setClause = ONBOARDING_COLUMNS.map((c) => `${c} = ?`).join(", ");
  const params = ONBOARDING_COLUMNS.map((c) => (JSON_COLUMNS.has(c) ? JSON.stringify(clean[c]) : clean[c]));
  await query(`UPDATE employee_onboarding SET ${setClause} WHERE invite_token = ?`, [...params, req.params.token]);
  res.json({ ok: true });
});

router.post("/:token/submit", async (req, res) => {
  const [row] = await query("SELECT user_id, status FROM employee_onboarding WHERE invite_token = ?", [req.params.token]);
  if (!row) return res.status(404).json({ error: "This invite link is invalid." });
  if (!["Draft", "Rejected"].includes(row.status)) return res.status(400).json({ error: "This form has already been submitted." });
  await query(
    `UPDATE employee_onboarding SET status='Submitted', submitted_at=NOW(), decided_by=NULL, decided_at=NULL, rejection_reason=NULL WHERE invite_token = ?`,
    [req.params.token]
  );
  const [emp] = await query("SELECT name FROM users WHERE id = ?", [row.user_id]);
  const audience = await approverAudience("employee_onboarding", ["super_admin", "admin", "admin_exec", "hr"]);
  await query("INSERT INTO notifications (id, type, title, body, audience) VALUES (?, 'approval', ?, ?, ?)",
    [nextId("NT"), "Onboarding form submitted", `${emp?.name || row.user_id} submitted their Employee Details Form for review.`, JSON.stringify(audience)]);
  res.json({ ok: true });
});

module.exports = router;
