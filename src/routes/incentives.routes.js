const express = require("express");
const { query } = require("../config/db");
const { requireAuth } = require("../middleware/auth");
const { requireRole, isAdminLike } = require("../middleware/roles");
const { nextId } = require("../utils/helpers");
const { calcFlatIncentive, calcSlabIncentive, validateSlabs } = require("../utils/incentiveCalc");
const { generateIncentiveReportPdf } = require("../utils/incentiveReportPdf");

const router = express.Router();
router.use(requireAuth);

// ---------------------------------------------------------------------------
// MINE — a salesperson's own incentive lines (My Incentives tab)
// ---------------------------------------------------------------------------
router.get("/mine", async (req, res) => {
  const lines = await query(
    `SELECT il.*, q.customer AS customer
     FROM incentive_lines il JOIN quotations q ON q.id = il.quotation_id
     WHERE il.salesperson_id = ? ORDER BY il.created_at DESC`,
    [req.user.id]
  );
  res.json(lines);
});

// Quotation page's own incentive panel — admin/sales_manager see any quotation's lines; anyone
// else only sees it when they're actually the credited salesperson on at least one of them (a
// quotation shows no incentive info at all to someone with no stake in it).
router.get("/by-quotation/:quotationId", async (req, res) => {
  const lines = await query(
    `SELECT il.*, u.name AS salesperson_name FROM incentive_lines il JOIN users u ON u.id = il.salesperson_id
     WHERE il.quotation_id = ? ORDER BY il.created_at`,
    [req.params.quotationId]
  );
  const allowed = isAdminLike(req.user.roles) || req.user.roles.includes("sales_manager") || lines.some((l) => l.salesperson_id === req.user.id);
  res.json(allowed ? lines : []);
});

router.get("/mine/pdf", async (req, res) => {
  const [me] = await query("SELECT name FROM users WHERE id = ?", [req.user.id]);
  const lines = await query(
    `SELECT il.*, q.customer AS customer FROM incentive_lines il JOIN quotations q ON q.id = il.quotation_id
     WHERE il.salesperson_id = ? ORDER BY il.created_at`,
    [req.user.id]
  );
  generateIncentiveReportPdf(me?.name || "", lines, res);
});

router.get("/salesperson/:userId/pdf", requireRole(["admin_like"]), async (req, res) => {
  const [user] = await query("SELECT name FROM users WHERE id = ?", [req.params.userId]);
  if (!user) return res.status(404).json({ error: "Not found" });
  const lines = await query(
    `SELECT il.*, q.customer AS customer FROM incentive_lines il JOIN quotations q ON q.id = il.quotation_id
     WHERE il.salesperson_id = ? ORDER BY il.created_at`,
    [req.params.userId]
  );
  generateIncentiveReportPdf(user.name, lines, res);
});

// ---------------------------------------------------------------------------
// SETTINGS — admin configures each salesperson's flat rate or slab plan
// ---------------------------------------------------------------------------
router.get("/settings", requireRole(["admin_like"]), async (req, res) => {
  const users = await query("SELECT id, name, roles FROM users WHERE active = 1 ORDER BY name");
  const settings = await query("SELECT * FROM salesperson_incentive_settings");
  const byUser = Object.fromEntries(settings.map((s) => [s.user_id, s]));
  res.json(users.map((u) => {
    const s = byUser[u.id];
    return {
      id: u.id, name: u.name, roles: u.roles,
      incentiveType: s?.incentive_type || null,
      defaultRate: s?.default_rate ?? null,
      incentivePlanId: s?.incentive_plan_id || null,
    };
  }));
});

// Upserts the salesperson's current setup and records it in user_plan_history, stamped with
// when it takes effect — so changing someone's rate today never rewrites what an earlier
// payment (calculated against whatever was effective on its own date) already earned.
router.patch("/settings/:userId", requireRole(["admin_like"]), async (req, res) => {
  const { incentiveType, rate, planId, effectiveFrom } = req.body;
  if (incentiveType !== "flat" && incentiveType !== "slab") return res.status(400).json({ error: "incentiveType must be 'flat' or 'slab'" });
  if (incentiveType === "flat" && (rate == null || Number(rate) < 0 || Number(rate) > 1)) return res.status(400).json({ error: "A rate between 0 and 1 is required for a flat plan" });
  if (incentiveType === "slab" && !planId) return res.status(400).json({ error: "A plan is required for a slab-based setup" });
  const userId = req.params.userId;
  const finalRate = incentiveType === "flat" ? Number(rate) : null;
  const finalPlanId = incentiveType === "slab" ? planId : null;
  await query(
    `INSERT INTO salesperson_incentive_settings (user_id, incentive_type, default_rate, incentive_plan_id, updated_by)
     VALUES (?,?,?,?,?)
     ON DUPLICATE KEY UPDATE incentive_type=?, default_rate=?, incentive_plan_id=?, updated_by=?`,
    [userId, incentiveType, finalRate, finalPlanId, req.user.id, incentiveType, finalRate, finalPlanId, req.user.id]
  );
  await query(
    `INSERT INTO user_plan_history (id, user_id, incentive_type, rate, incentive_plan_id, effective_from, created_by)
     VALUES (?,?,?,?,?,?,?)`,
    [nextId("UPH"), userId, incentiveType, finalRate, finalPlanId, effectiveFrom || new Date().toISOString().slice(0, 10), req.user.id]
  );
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// PLANS — named, reusable slab/tier definitions
// ---------------------------------------------------------------------------
router.get("/plans", requireRole(["admin_like"]), async (req, res) => {
  res.json(await query("SELECT * FROM incentive_plans ORDER BY name"));
});

router.post("/plans", requireRole(["admin_like"]), async (req, res) => {
  const { name, slabs } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: "A plan name is required" });
  try {
    validateSlabs(slabs);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  const id = nextId("IPL");
  await query("INSERT INTO incentive_plans (id, name, slabs, created_by) VALUES (?,?,?,?)", [id, name.trim(), JSON.stringify(slabs), req.user.id]);
  res.status(201).json({ id });
});

router.patch("/plans/:id", requireRole(["admin_like"]), async (req, res) => {
  const { name, slabs } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: "A plan name is required" });
  try {
    validateSlabs(slabs);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  await query("UPDATE incentive_plans SET name=?, slabs=? WHERE id=?", [name.trim(), JSON.stringify(slabs), req.params.id]);
  res.json({ ok: true });
});

// Safe to delete even if a salesperson is using it — both salesperson_incentive_settings and
// user_plan_history's incentive_plan_id are ON DELETE SET NULL, so they're left pointing at
// "no plan" rather than blocked or cascaded away; the admin would need to pick a new plan for
// anyone orphaned this way (visible on the Settings tab as "Not configured").
router.delete("/plans/:id", requireRole(["admin_like"]), async (req, res) => {
  await query("DELETE FROM incentive_plans WHERE id = ?", [req.params.id]);
  res.json({ ok: true });
});

// "Test an amount against a plan" calculator for the Settings screen — pure math, nothing
// persisted. Reuses the exact same functions the live payment hook uses (incentiveCalc.js), so
// what the admin previews here is guaranteed to match what actually gets calculated.
router.post("/test-calc", requireRole(["admin_like"]), async (req, res) => {
  const { incentiveType, rate, planId, priorMonthlyNet, baseAmount, bankCharges, otherCosts } = req.body;
  try {
    if (incentiveType === "slab") {
      const [plan] = await query("SELECT slabs FROM incentive_plans WHERE id = ?", [planId]);
      if (!plan) return res.status(404).json({ error: "Plan not found" });
      return res.json(calcSlabIncentive({ priorMonthlyNet: priorMonthlyNet || 0, baseAmount, bankCharges, otherCosts, slabs: plan.slabs }));
    }
    return res.json(calcFlatIncentive({ baseAmount, bankCharges, otherCosts, rate }));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// ---------------------------------------------------------------------------
// LINES — admin's full list across every salesperson (Pending/Verified/Paid/Revoked tabs)
// ---------------------------------------------------------------------------
router.get("/lines", requireRole(["admin_like"]), async (req, res) => {
  const lines = await query(
    `SELECT il.*, q.customer AS customer, u.name AS salesperson_name
     FROM incentive_lines il
     JOIN quotations q ON q.id = il.quotation_id
     JOIN users u ON u.id = il.salesperson_id
     ORDER BY il.created_at DESC`
  );
  res.json(lines);
});

// Verifying lets the admin record the bank charges/other costs actually incurred on this
// payment before it's approved for payout — recomputed here with the line's own rate (the exact
// same formula as a flat-rate payment, which is all a recompute against an already-known rate
// ever is, slab or flat) via calcFlatIncentive. finalAmountOverride lets the admin round or
// adjust the payout itself, but only with a note explaining why (see override_note).
router.patch("/lines/:id/verify", requireRole(["admin_like"]), async (req, res) => {
  const { bankCharges = 0, otherCosts = 0, finalAmountOverride, overrideNote } = req.body;
  const [line] = await query("SELECT * FROM incentive_lines WHERE id = ?", [req.params.id]);
  if (!line) return res.status(404).json({ error: "Not found" });
  if (line.status !== "estimated") return res.status(400).json({ error: "Only an estimated line can be verified" });

  const result = calcFlatIncentive({ baseAmount: line.base_amount, bankCharges, otherCosts, rate: line.rate });
  const finalAmount = finalAmountOverride != null ? Number(finalAmountOverride) : result.finalAmount;
  if (finalAmountOverride != null && Math.abs(finalAmount - result.finalAmount) > 0.005 && !overrideNote?.trim()) {
    return res.status(400).json({ error: "A note is required when overriding the calculated amount" });
  }
  await query(
    `UPDATE incentive_lines SET bank_charges=?, other_costs=?, net_amount=?, calculated_amount=?, final_amount=?, override_note=?,
       status='verified', verified_by=?, verified_at=NOW() WHERE id=?`,
    [bankCharges, otherCosts, result.netAmount, result.calculatedAmount, finalAmount,
     (finalAmountOverride != null && overrideNote?.trim()) ? overrideNote.trim() : null, req.user.id, req.params.id]
  );
  res.json({ ok: true });
});

router.patch("/lines/:id/reject", requireRole(["admin_like"]), async (req, res) => {
  const { reason } = req.body;
  if (!reason?.trim()) return res.status(400).json({ error: "A reason is required" });
  const [line] = await query("SELECT status FROM incentive_lines WHERE id = ?", [req.params.id]);
  if (!line) return res.status(404).json({ error: "Not found" });
  if (line.status !== "estimated") return res.status(400).json({ error: "Only an estimated line can be rejected" });
  await query("UPDATE incentive_lines SET status='rejected', reject_reason=? WHERE id=?", [reason.trim(), req.params.id]);
  res.json({ ok: true });
});

router.patch("/lines/:id/pay", requireRole(["admin_like"]), async (req, res) => {
  const [line] = await query("SELECT status FROM incentive_lines WHERE id = ?", [req.params.id]);
  if (!line) return res.status(404).json({ error: "Not found" });
  if (line.status !== "verified") return res.status(400).json({ error: "Only a verified line can be marked paid" });
  await query("UPDATE incentive_lines SET status='paid', paid_at=NOW() WHERE id=?", [req.params.id]);
  res.json({ ok: true });
});

// Revoking a line that was already paid out tracks the amount as recoverable (owed back) —
// there's no automatic clawback mechanism, this is just a record for Accounts to chase.
router.patch("/lines/:id/revoke", requireRole(["admin_like"]), async (req, res) => {
  const { reason } = req.body;
  if (!reason?.trim()) return res.status(400).json({ error: "A reason is required" });
  const [line] = await query("SELECT status, final_amount FROM incentive_lines WHERE id = ?", [req.params.id]);
  if (!line) return res.status(404).json({ error: "Not found" });
  if (line.status !== "verified" && line.status !== "paid") return res.status(400).json({ error: "Only a verified or paid line can be revoked" });
  const recoverable = line.status === "paid" ? line.final_amount : null;
  await query("UPDATE incentive_lines SET status='revoked', revoke_reason=?, recoverable_amount=? WHERE id=?", [reason.trim(), recoverable, req.params.id]);
  res.json({ ok: true });
});

// Admin reviewed a refund flag and decided it didn't warrant a revoke (e.g. a tiny partial
// refund) — clears the flag without changing status.
router.patch("/lines/:id/clear-refund-flag", requireRole(["admin_like"]), async (req, res) => {
  await query("UPDATE incentive_lines SET refund_flagged_at=NULL WHERE id=?", [req.params.id]);
  res.json({ ok: true });
});

module.exports = router;
