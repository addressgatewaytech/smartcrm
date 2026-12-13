const express = require("express");
const { query, withTransaction } = require("../config/db");
const { requireAuth } = require("../middleware/auth");
const { requireRole, isAdminLike } = require("../middleware/roles");
const { nextId, nextSequentialId, daysFromNow, findOrCreateCustomer } = require("../utils/helpers");
const { requireRoleOrApprovalTypeDesignation, isAssignedApprover, approverAudience } = require("../utils/designationApproval");
const { generateJobCardPdf } = require("../utils/jobCardPdf");

const router = express.Router();
router.use(requireAuth);

router.get("/", async (req, res) => {
  // Admin-tier, Sales/Ops Manager, PRO Head, and Accounts see every job card — Accounts needs
  // this to sign off on any job card awaiting their approval (see POST /direct below), not just
  // ones traced back to a quotation they happen to own — everyone else only theirs.
  const isExempt = isAdminLike(req.user.roles) || req.user.roles.includes("viewer") || req.user.roles.includes("sales_manager") || req.user.roles.includes("ops_manager") || req.user.roles.includes("pro_head") || req.user.roles.includes("accounts");
  const isOpsMember = !isExempt && (req.user.roles.includes("ops_member") || req.user.roles.includes("pro"));
  // Anyone not exempt and not scoped by assignment above (sales_exec, hr, data_manager,
  // lead_manager, or any other role granted Job Cards access) falls back to the same traceable
  // quotation-ownership scoping used everywhere else — hr/data_manager have no natural
  // "assignee" concept here, so this is the closest available "did I bring this job in" proxy,
  // and it's what previously left them unscoped entirely (seeing every job card in the company).
  const isOwnerScoped = !isExempt && !isOpsMember;
  // Traces each job card back through its sales order -> quotation -> deal -> lead to find who
  // originally brought in the business — distinct from job_cards.created_by, which is whoever
  // triggered onboarding/direct-creation, not necessarily the original lead owner. Job cards
  // created directly (no sales_order_id) have no lead lineage, so this comes back NULL for them.
  const rows = await query(`
    SELECT jc.*, u.name AS lead_creator_name, q.owner AS quotation_owner
    FROM job_cards jc
    LEFT JOIN sales_orders so ON so.id = jc.sales_order_id
    LEFT JOIN quotations q ON q.id = so.quotation_id
    LEFT JOIN deals d ON d.id = q.deal_id
    LEFT JOIN leads l ON l.id = d.lead_id
    LEFT JOIN users u ON u.id = l.owner
    ORDER BY jc.created_at DESC
  `);
  const assignees = await query("SELECT * FROM job_card_assignees");
  const logs = await query("SELECT * FROM job_card_status_log ORDER BY at ASC");
  let out = rows.map((r) => ({
    ...r,
    checklist: r.checklist || [],
    assignees: assignees.filter((a) => a.job_card_id === r.id).map((a) => a.user_id),
    statusLog: logs.filter((l) => l.job_card_id === r.id),
  }));
  if (isOpsMember) out = out.filter((j) => j.assignees.includes(req.user.id));
  // Same visibility rule as /deals, /sales-orders, /invoices: only their own job cards — from a
  // quotation they own, plus anything they directly created themselves (no sales order to trace
  // ownership through) or that has no traceable owner at all.
  if (isOwnerScoped) {
    out = out.filter((j) => j.quotation_owner === req.user.id || (!j.sales_order_id && j.created_by === req.user.id) || (j.sales_order_id && !j.quotation_owner));
  }
  out = out.map(({ quotation_owner, ...rest }) => rest);
  res.json(out);
});

// Direct creation — bypasses the quotation pipeline. Starts at "Pending Approval", requires
// Accounts (or Admin-tier) sign-off before Operations can assign anyone. Restricted to the
// same roles the prototype allows: sales/ops leadership + admin tier.
router.post("/direct", requireRole(["sales_manager", "sales_exec", "ops_manager", "pro_head", "admin_like"]), async (req, res) => {
  const { customer, service, description } = req.body;
  const id = await withTransaction((conn) => nextSequentialId(conn, "AGBSJC", "job_card"));
  const [tpl] = await query("SELECT steps FROM checklist_templates WHERE service = ?", [service]);
  const steps = tpl ? tpl.steps : [];
  const checklist = steps.map((label, i) => ({ id: `CI-${i}`, label, done: false }));
  // If this resolves to an existing customer via phone/email (not the typed name), use its real
  // name for this job card's own `customer` too, instead of leaving the two mismatched.
  const { customerId, resolvedName } = await findOrCreateCustomer(query, { name: customer, ownerId: req.user.id });

  await query(
    `INSERT INTO job_cards (id, customer, service, description, status, priority, target_date, checklist, created_by, customer_id) VALUES (?,?,?,?, 'Pending Approval', 'Normal', ?, ?, ?, ?)`,
    [id, resolvedName, service, description || null, daysFromNow(7), JSON.stringify(checklist), req.user.id, customerId]
  );
  await query("INSERT INTO job_card_status_log (job_card_id, status, by_user) VALUES (?, 'Pending Approval', ?)", [id, req.user.id]);
  const audience = await approverAudience("job_card_signoff", ["super_admin", "admin", "admin_exec", "accounts"]);
  await query("INSERT INTO notifications (id, type, title, body, audience) VALUES (?, 'approval', ?, ?, ?)",
    [nextId("NT"), "Job card awaiting approval", `${id} for ${resolvedName} (${service}) needs Accounts approval before Operations can assign it.`, JSON.stringify(audience)]);

  res.status(201).json({ id });
});

router.post("/:id/approve", requireRoleOrApprovalTypeDesignation(["accounts", "admin_like"], "job_card_signoff"), async (req, res) => {
  await query("UPDATE job_cards SET status = 'Created' WHERE id = ? AND status = 'Pending Approval'", [req.params.id]);
  await query("INSERT INTO job_card_status_log (job_card_id, status, by_user, note) VALUES (?, 'Created', ?, 'Approved by Accounts')", [req.params.id, req.user.id]);
  res.json({ ok: true });
});

router.post("/:id/reject", requireRoleOrApprovalTypeDesignation(["accounts", "admin_like"], "job_card_signoff"), async (req, res) => {
  const { reason } = req.body;
  await query("UPDATE job_cards SET status = 'Cancelled', cancel_reason = ? WHERE id = ? AND status = 'Pending Approval'", [reason, req.params.id]);
  await query("INSERT INTO job_card_status_log (job_card_id, status, by_user, note) VALUES (?, 'Cancelled', ?, ?)", [req.params.id, req.user.id, reason]);
  res.json({ ok: true });
});

router.post("/:id/assign", requireRole(["ops_manager", "pro_head", "admin_like"]), async (req, res) => {
  const { assignees } = req.body; // array of userIds
  await query("DELETE FROM job_card_assignees WHERE job_card_id = ?", [req.params.id]);
  for (const uid of assignees || []) await query("INSERT INTO job_card_assignees (job_card_id, user_id) VALUES (?,?)", [req.params.id, uid]);
  await query("UPDATE job_cards SET status = IF(status = 'Created', 'Assigned', status) WHERE id = ?", [req.params.id]);
  // Placeholders expanded explicitly — see the note in leads.routes.js: pool.execute() doesn't
  // expand an array param for IN, so this silently returned no names and every assignment was
  // logged as "Unassigned".
  const names = assignees?.length
    ? await query(`SELECT name FROM users WHERE id IN (${assignees.map(() => "?").join(",")})`, assignees)
    : [];
  await query("INSERT INTO job_card_status_log (job_card_id, status, by_user, note) VALUES (?, 'Assigned', ?, ?)",
    [req.params.id, req.user.id, names.length ? `Assigned to ${names.map((n) => n.name).join(", ")}` : "Unassigned"]);
  res.json({ ok: true });
});

// The Client Onboarding SOP's "Create Subscription" step (Knowledge Base) is a manual Zoho action
// today for Growth Partner Program clients. Once a GP job card carries a real package_tier (set at
// quotation time via the Package picker — never guessed from price or free-text parsing), this
// automates that step: create a fresh subscription, renew a matching one, or — if the customer's
// existing subscription is on a *different* tier — leave it alone and flag it, since an upgrade/
// downgrade is a billing decision a person should make, not something to silently resolve.
async function handleGrowthPartnerCompletion(jobId, job, byUserId) {
  if (job.service !== "Growth Partner Program") return;
  // No package_tier (or a since-renamed/removed tier) means there's nothing safe to auto-create
  // from — silently doing nothing here previously left the subscription just never appearing,
  // with no record anywhere that the automation had even tried. Flag it instead, so Accounts/Admin
  // know to set the tier or create the subscription by hand.
  const tier = job.package_tier
    ? (await query("SELECT annual_fee FROM subscription_tiers WHERE plan_name = 'Growth Partner Program' AND tier_name = ?", [job.package_tier]))[0]
    : null;
  if (!tier) {
    const reason = job.package_tier
      ? `its package tier ("${job.package_tier}") no longer exists in the plan catalog`
      : `its quotation never had a package tier set (added as a plain line item instead of via the Package picker)`;
    const note = `Growth Partner Program subscription NOT created automatically — ${reason}. Create it manually on the Subscriptions page.`;
    await query("INSERT INTO job_card_status_log (job_card_id, status, by_user, note) VALUES (?, 'Updated', ?, ?)", [jobId, byUserId, note]);
    await query("INSERT INTO notifications (id, type, title, body, audience) VALUES (?, 'accounts', ?, ?, ?)", [
      nextId("NT"), "Growth Partner subscription needs manual setup",
      `${jobId} — ${job.customer} — ${reason}.`,
      JSON.stringify(["super_admin", "admin", "admin_exec", "accounts"]),
    ]);
    return;
  }
  const [existing] = await query(
    `SELECT id, tier_name FROM customer_subscriptions WHERE customer_id = ? AND plan_name = 'Growth Partner Program' AND status = 'Active' AND expiry_date >= CURDATE() ORDER BY expiry_date DESC LIMIT 1`,
    [job.customer_id]
  );
  const startDate = daysFromNow(0);
  const expiryDate = new Date(new Date(startDate).setFullYear(new Date(startDate).getFullYear() + 1)).toISOString().slice(0, 10);
  let note;
  if (!existing) {
    const subId = nextId("SUB");
    await query(
      `INSERT INTO customer_subscriptions (id, customer_id, customer, plan_name, tier_name, annual_fee, start_date, expiry_date, status) VALUES (?,?,?,?,?,?,?,?, 'Active')`,
      [subId, job.customer_id, job.customer, "Growth Partner Program", job.package_tier, tier.annual_fee, startDate, expiryDate]
    );
    note = `Growth Partner Program subscription ${subId} (${job.package_tier}) created automatically on completion.`;
  } else if (existing.tier_name === job.package_tier) {
    await query("UPDATE customer_subscriptions SET start_date=?, expiry_date=?, status='Active' WHERE id=?", [startDate, expiryDate, existing.id]);
    note = `Growth Partner Program subscription ${existing.id} renewed automatically on completion.`;
  } else {
    note = `This job's package (${job.package_tier}) differs from the customer's active subscription (${existing.tier_name}) — review and update the subscription manually.`;
  }
  await query("INSERT INTO job_card_status_log (job_card_id, status, by_user, note) VALUES (?, 'Updated', ?, ?)", [jobId, byUserId, note]);
}

router.post("/:id/status", async (req, res) => {
  const { status, reason } = req.body; // "On Hold" | "In Progress" | "Completed" | "Cancelled"
  let completingJob = null;
  if (status === "Completed") {
    const [job] = await query("SELECT checklist, service, customer, customer_id, package_tier FROM job_cards WHERE id = ?", [req.params.id]);
    const checklist = job.checklist || [];
    if (checklist.length > 0 && checklist.some((c) => !c.done)) return res.status(400).json({ error: "All checklist items must be completed first" });
    // Whoever is assigned to the work (ops_member) can drive it to done, but only an Operations
    // Manager/PRO Head (or Admin-tier, or an assigned "Job Card Completion Approval" designation)
    // can actually mark it Completed.
    const canComplete = req.user.roles.includes("ops_manager") || req.user.roles.includes("pro_head") || isAdminLike(req.user.roles) || (await isAssignedApprover(req.user.id, "job_card_completion"));
    if (!canComplete) return res.status(403).json({ error: "Only an Operations Manager can mark a job card complete" });
    completingJob = job;
  }
  await query("UPDATE job_cards SET status = ?, cancel_reason = ? WHERE id = ?", [status, status === "Cancelled" ? reason : null, req.params.id]);
  await query("INSERT INTO job_card_status_log (job_card_id, status, by_user, note) VALUES (?,?,?,?)", [req.params.id, status, req.user.id, reason || null]);
  if (completingJob) await handleGrowthPartnerCompletion(req.params.id, completingJob, req.user.id);
  res.json({ ok: true });
});

// Activity log entries below use a non-status "status" label (Checklist/Updated/Comment) so they
// sit in the same chronological table/timeline as real status transitions without being confused
// for one — nothing reads job_card_status_log expecting every row to be a real job_cards.status
// value, so this is a safe reuse of the existing table rather than adding a parallel one.
router.patch("/:id", async (req, res) => {
  const { priority, targetDate } = req.body;
  const [job] = await query("SELECT priority, target_date FROM job_cards WHERE id = ?", [req.params.id]);
  await query("UPDATE job_cards SET priority = COALESCE(?, priority), target_date = COALESCE(?, target_date) WHERE id = ?", [priority || null, targetDate || null, req.params.id]);
  const notes = [];
  if (priority && priority !== job.priority) notes.push(`Priority changed from ${job.priority} to ${priority}`);
  if (targetDate && targetDate !== String(job.target_date || "").slice(0, 10)) notes.push(`Target date changed to ${targetDate}`);
  for (const note of notes) {
    await query("INSERT INTO job_card_status_log (job_card_id, status, by_user, note) VALUES (?, 'Updated', ?, ?)", [req.params.id, req.user.id, note]);
  }
  res.json({ ok: true });
});

// Admin-only mistake correction — the job card was created/completed under the wrong customer
// (typo, wrong record picked, duplicate later merged, etc). Works at any status, including
// Completed/Cancelled, unlike the normal edit routes above which lock once a job is done.
// Only repoints THIS job card's own customer/customer_id — it does not move anything that already
// happened under the old customer (e.g. a Growth Partner subscription auto-created on completion,
// see handleGrowthPartnerCompletion above), so the log entry says so and the UI should too.
router.patch("/:id/customer", requireRole(["admin_like"]), async (req, res) => {
  const { customerId } = req.body;
  if (!customerId) return res.status(400).json({ error: "Choose the customer to move this job card to" });
  const [job] = await query("SELECT customer, customer_id FROM job_cards WHERE id = ?", [req.params.id]);
  if (!job) return res.status(404).json({ error: "Not found" });
  const [customer] = await query("SELECT id, name FROM customers WHERE id = ?", [customerId]);
  if (!customer) return res.status(400).json({ error: "That customer no longer exists" });
  if (customer.id === job.customer_id) return res.status(400).json({ error: "This job card is already linked to that customer" });
  await query("UPDATE job_cards SET customer = ?, customer_id = ? WHERE id = ?", [customer.name, customer.id, req.params.id]);
  await query(
    "INSERT INTO job_card_status_log (job_card_id, status, by_user, note) VALUES (?, 'Updated', ?, ?)",
    [req.params.id, req.user.id, `Customer corrected from "${job.customer}" to "${customer.name}" (admin). Any invoices, subscriptions or documents already created under the old customer are not moved automatically.`]
  );
  res.json({ ok: true });
});

router.post("/:id/checklist", async (req, res) => {
  const [job] = await query("SELECT checklist FROM job_cards WHERE id = ?", [req.params.id]);
  const checklist = job.checklist || [];
  let note = null;
  if (req.body.itemId) {
    const item = checklist.find((c) => c.id === req.body.itemId);
    if (req.body.remove) {
      note = item ? `Checklist item removed: "${item.label}"` : null;
      const updated = checklist.filter((c) => c.id !== req.body.itemId);
      await query("UPDATE job_cards SET checklist = ? WHERE id = ?", [JSON.stringify(updated), req.params.id]);
    } else {
      note = item ? `Checklist item marked ${item.done ? "not done" : "done"}: "${item.label}"` : null;
      const updated = checklist.map((c) => (c.id === req.body.itemId ? { ...c, done: !c.done } : c));
      await query("UPDATE job_cards SET checklist = ? WHERE id = ?", [JSON.stringify(updated), req.params.id]);
    }
  } else if (req.body.label) {
    checklist.push({ id: `CI-${Date.now()}`, label: req.body.label, done: false });
    await query("UPDATE job_cards SET checklist = ? WHERE id = ?", [JSON.stringify(checklist), req.params.id]);
    note = `Checklist item added: "${req.body.label}"`;
  }
  if (note) await query("INSERT INTO job_card_status_log (job_card_id, status, by_user, note) VALUES (?, 'Checklist', ?, ?)", [req.params.id, req.user.id, note]);
  res.json({ ok: true });
});

// Free-text notes any user with visibility into this job card can add — keeps a running,
// documented history alongside the automatic status/checklist/assignment entries.
router.post("/:id/comment", async (req, res) => {
  const { note } = req.body;
  if (!note?.trim()) return res.status(400).json({ error: "Comment can't be empty" });
  await query("INSERT INTO job_card_status_log (job_card_id, status, by_user, note) VALUES (?, 'Comment', ?, ?)", [req.params.id, req.user.id, note.trim()]);
  res.status(201).json({ ok: true });
});

router.get("/:id/pdf", async (req, res) => {
  const [job] = await query("SELECT * FROM job_cards WHERE id = ?", [req.params.id]);
  if (!job) return res.status(404).json({ error: "Not found" });
  const assigneeIds = (await query("SELECT user_id FROM job_card_assignees WHERE job_card_id = ?", [req.params.id])).map((a) => a.user_id);
  const log = await query("SELECT * FROM job_card_status_log WHERE job_card_id = ? ORDER BY at ASC", [req.params.id]);
  const userIds = [...new Set([...assigneeIds, ...log.map((l) => l.by_user).filter(Boolean)])];
  const users = userIds.length
    ? await query(`SELECT id, name FROM users WHERE id IN (${userIds.map(() => "?").join(",")})`, userIds)
    : [];
  const nameOf = (id) => users.find((u) => u.id === id)?.name || id;
  generateJobCardPdf({
    ...job,
    checklist: job.checklist || [],
    assigneeNames: assigneeIds.map(nameOf),
    statusLog: log.map((l) => ({ status: l.status, note: l.note, at: l.at, byName: nameOf(l.by_user) })),
  }, res);
});

// Admin-only hard delete — for cleaning up test/mistaken job cards. Child rows (assignees,
// status log) cascade via FK ON DELETE CASCADE.
router.delete("/:id", requireRole(["admin_like"]), async (req, res) => {
  await query("DELETE FROM job_cards WHERE id = ?", [req.params.id]);
  res.json({ ok: true });
});

module.exports = router;
