// DB-aware wiring around incentiveCalc.js's pure math — called from invoices.routes.js right
// after a payment is recorded, corrected, or deleted. Every incentive_lines row this creates
// starts life as 'estimated'; nothing here ever marks one verified/paid/rejected/revoked — that's
// an admin action (Incentives section, a later phase).
const { query } = require("../config/db");
const { nextId } = require("./helpers");
const { calcFlatIncentive, calcSlabIncentive } = require("./incentiveCalc");

// Same traversal leg as invoices.routes.js's ownerForInvoice, stopping at the quotation (not the
// deal-owner subscription fallback) — a subscription-billed invoice has no quotation to credit an
// incentive against, so it's simply out of scope for incentives in this version.
async function resolveQuotationId(invoiceId) {
  const [invoice] = await query("SELECT sales_order_id FROM invoices WHERE id = ?", [invoiceId]);
  if (!invoice?.sales_order_id) return null;
  const [so] = await query("SELECT quotation_id FROM sales_orders WHERE id = ?", [invoice.sales_order_id]);
  return so?.quotation_id || null;
}

// Whichever plan/rate was in effect on the payment's date — user_plan_history is a point-in-time
// record, so changing someone's plan today never alters what an earlier payment earned. Falls
// back to their current settings only when they have no history row yet (e.g. right after being
// configured for the first time, before any history exists).
async function getEffectiveSettings(userId, asOfDate) {
  const [history] = await query(
    "SELECT incentive_type, rate, incentive_plan_id FROM user_plan_history WHERE user_id = ? AND effective_from <= ? ORDER BY effective_from DESC LIMIT 1",
    [userId, asOfDate]
  );
  if (history) return history;
  const [current] = await query(
    "SELECT incentive_type, default_rate AS rate, incentive_plan_id FROM salesperson_incentive_settings WHERE user_id = ?",
    [userId]
  );
  return current || null;
}

// How much of this salesperson's net collections this calendar month already happened before
// this payment — the slab engine needs this to know which band a new payment's slice starts in
// (see incentiveCalc.calcSlabIncentive). Rejected/revoked lines are excluded since they ended up
// not counting toward anything.
async function priorMonthlyNet(userId, paidAt) {
  const [row] = await query(
    `SELECT COALESCE(SUM(net_amount), 0) AS total FROM incentive_lines
     WHERE salesperson_id = ? AND status NOT IN ('rejected', 'revoked')
       AND YEAR(created_at) = YEAR(?) AND MONTH(created_at) = MONTH(?)`,
    [userId, paidAt, paidAt]
  );
  return Number(row?.total || 0);
}

async function calcForSalesperson(salespersonId, pfAmount, paidAt) {
  const settings = await getEffectiveSettings(salespersonId, paidAt);
  if (!settings) return null; // salesperson has no incentive setup — nothing to calculate
  if (settings.incentive_type === "slab") {
    const [plan] = await query("SELECT slabs FROM incentive_plans WHERE id = ?", [settings.incentive_plan_id]);
    if (!plan) return null;
    const prior = await priorMonthlyNet(salespersonId, paidAt);
    return calcSlabIncentive({ priorMonthlyNet: prior, baseAmount: pfAmount, slabs: plan.slabs });
  }
  if (settings.rate == null) return null;
  return calcFlatIncentive({ baseAmount: pfAmount, rate: settings.rate });
}

/**
 * Called right after a payment is recorded (POST /invoices/:id/payments, non-refund only).
 * Creates one incentive_lines row, status 'estimated', if — and only if — the invoice traces
 * back to a quotation with an owner, that owner has an incentive setup configured, and the
 * payment actually collected some Professional Fee (a pure Government Fee payment incentivizes
 * nothing, same rule the Dashboard's "Payment collected" KPI already follows). Returns the new
 * line's id, or null when any of those don't hold — none of those are errors, just nothing to do.
 */
async function createIncentiveLineForPayment({ paymentId, invoiceId, pfAmount, paidAt }) {
  const pf = Number(pfAmount || 0);
  if (pf <= 0.005) return null;
  const quotationId = await resolveQuotationId(invoiceId);
  if (!quotationId) return null;
  const [quotation] = await query("SELECT owner FROM quotations WHERE id = ?", [quotationId]);
  const salespersonId = quotation?.owner;
  if (!salespersonId) return null;

  const result = await calcForSalesperson(salespersonId, pf, paidAt);
  if (!result) return null;

  const id = nextId("INC");
  await query(
    `INSERT INTO incentive_lines
       (id, quotation_id, payment_id, salesperson_id, base_amount, bank_charges, other_costs,
        net_amount, rate, calculated_amount, final_amount, slab_breakdown, status)
     VALUES (?,?,?,?,?,0,0,?,?,?,?,?,'estimated')`,
    [id, quotationId, paymentId, salespersonId, pf, result.netAmount, result.rate,
     result.calculatedAmount, result.finalAmount, result.breakdown ? JSON.stringify(result.breakdown) : null]
  );
  return id;
}

/**
 * Called after a payment correction (PATCH /invoices/:id/payments/:paymentId). A line still
 * 'estimated' is safe to drop and recompute from scratch with the corrected amount — nothing has
 * been reviewed yet. One already verified/paid/rejected/revoked is left completely alone; the
 * admin already signed off on that number, so a later typo fix to the payment should prompt a
 * manual revoke + re-review instead of silently changing it underneath them.
 */
async function recalcIncentiveLineForPayment({ paymentId, invoiceId, pfAmount, paidAt }) {
  const [line] = await query("SELECT id, status FROM incentive_lines WHERE payment_id = ?", [paymentId]);
  if (line && line.status !== "estimated") return null;
  if (line) await query("DELETE FROM incentive_lines WHERE id = ?", [line.id]);
  return createIncentiveLineForPayment({ paymentId, invoiceId, pfAmount, paidAt });
}

/**
 * Called after a refund is recorded (POST /invoices/:id/payments with isRefund true). A refund
 * doesn't get its own incentive line (there's no such thing as a negative incentive on paper) —
 * instead every not-yet-rejected/revoked line already on this quotation gets flagged for an admin
 * to review and decide whether to revoke (see incentive_lines.refund_flagged_at).
 */
async function flagRefundForInvoice(invoiceId) {
  const quotationId = await resolveQuotationId(invoiceId);
  if (!quotationId) return;
  await query(
    `UPDATE incentive_lines SET refund_flagged_at = NOW()
     WHERE quotation_id = ? AND status NOT IN ('rejected', 'revoked') AND refund_flagged_at IS NULL`,
    [quotationId]
  );
}

module.exports = { createIncentiveLineForPayment, recalcIncentiveLineForPayment, flagRefundForInvoice };
