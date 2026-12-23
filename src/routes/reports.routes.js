const express = require("express");
const { query } = require("../config/db");
const { requireAuth } = require("../middleware/auth");
const { quoteTotal } = require("../utils/helpers");
const { generateTablePdf } = require("../utils/reportPdf");
const { generateSalesReportPdf } = require("../utils/salesReportPdf");

const router = express.Router();
router.use(requireAuth);

// Generic "render this already-computed report table as a PDF" endpoint — the data is computed
// client-side (same as every other report in this app; see ReportsPage in App.jsx) and posted
// here just to be rendered, so any authenticated user can export a report they can already see on
// screen.
router.post("/pdf", (req, res) => {
  const { title, subtitle, columns, rows } = req.body;
  if (!title || !Array.isArray(columns) || !Array.isArray(rows)) return res.status(400).json({ error: "title, columns, and rows are required" });
  generateTablePdf({ title, subtitle, columns, rows }, res);
});

// Same "computed client-side, just rendered here" trust model as /pdf above — the Sales Report
// tab already scopes its own data to "my own" for any role without full Reports access (see
// FULL_REPORT_ACCESS_ROLES / reportState in App.jsx), so whatever this receives is only ever data
// the requesting user's own browser already had.
router.post("/sales-report-pdf", (req, res) => {
  const { title, subtitle, summary, bySalesPerson, notes, invoices, showSalesPersonColumn } = req.body;
  if (!title || !summary || !Array.isArray(invoices)) return res.status(400).json({ error: "title, summary, and invoices are required" });
  generateSalesReportPdf({ title, subtitle, summary, bySalesPerson, notes, invoices, showSalesPersonColumn }, res);
});

// The whole Reports module is read-only and open to every role — every department gets company
// performance visibility, not just Admin-tier/Sales Manager/Accounts/Executive as before.
const range = (req) => [req.query.from || "1970-01-01", req.query.to || "2999-12-31"];

router.get("/business-volume", async (req, res) => {
  const [from, to] = range(req);
  const rows = await query(
    `SELECT * FROM quotations WHERE fee_type = 'Professional Fee' AND DATE(created_at) BETWEEN ? AND ?`, [from, to]
  );
  const parsed = rows.map((q) => ({ ...q, items: q.items, ...quoteTotal(q.items, q.order_discount, q.order_discount_type) }));
  const approved = parsed.filter((q) => q.status === "Approved");
  res.json({
    quotationsIssued: parsed.length,
    totalQuoted: parsed.reduce((a, q) => a + q.total, 0),
    approvedValue: approved.reduce((a, q) => a + q.total, 0),
    winRate: parsed.length ? Math.round((approved.length / parsed.length) * 100) : 0,
    rows: parsed,
  });
});

router.get("/sales-by-person", async (req, res) => {
  const [from, to] = range(req);
  const owners = await query(`SELECT id, name FROM users WHERE JSON_CONTAINS(roles, '"sales_exec"') OR JSON_CONTAINS(roles, '"sales_manager"')`);
  const out = [];
  for (const owner of owners) {
    const leads = await query("SELECT COUNT(*) AS c FROM leads WHERE owner = ? AND DATE(created_at) BETWEEN ? AND ?", [owner.id, from, to]);
    const deals = await query("SELECT COUNT(*) AS c, SUM(stage='Won') AS won FROM deals WHERE owner = ? AND DATE(created_at) BETWEEN ? AND ?", [owner.id, from, to]);
    const quotes = await query(
      `SELECT q.* FROM quotations q LEFT JOIN deals d ON d.id = q.deal_id WHERE (d.owner = ? OR q.owner = ?) AND DATE(q.created_at) BETWEEN ? AND ?`,
      [owner.id, owner.id, from, to]
    );
    const parsedQuotes = quotes.map((q) => ({ ...q, items: q.items, ...quoteTotal(q.items, q.order_discount, q.order_discount_type) }));
    const businessVolume = parsedQuotes.filter((q) => q.status === "Approved" && q.fee_type === "Professional Fee").reduce((a, q) => a + q.total, 0);
    const pendingQuotes = parsedQuotes.filter((q) => !["Approved", "Rejected", "Expired"].includes(q.status)).length;
    const pendingLeads = await query("SELECT COUNT(*) AS c FROM leads WHERE owner = ? AND status NOT IN ('Qualified','Unqualified')", [owner.id]);

    out.push({
      owner: owner.name,
      leads: leads[0].c,
      deals: deals[0].c,
      dealsWon: deals[0].won || 0,
      quotations: parsedQuotes.length,
      businessVolume,
      pending: pendingQuotes + pendingLeads[0].c,
    });
  }
  res.json(out.sort((a, b) => b.businessVolume - a.businessVolume));
});

router.get("/collections", async (req, res) => {
  const [from, to] = range(req);
  const invoices = await query("SELECT * FROM invoices WHERE fee_type = 'Professional Fee' AND DATE(created_at) BETWEEN ? AND ?", [from, to]);
  const payments = await query("SELECT * FROM invoice_payments WHERE invoice_id IN (SELECT id FROM invoices) AND DATE(paid_at) BETWEEN ? AND ?", [from, to]);
  const totalInvoiced = invoices.reduce((a, i) => a + Number(i.amount), 0);
  const totalCollected = payments.reduce((a, p) => a + Number(p.amount), 0);
  res.json({ invoicesRaised: invoices.length, totalInvoiced, totalCollected, rows: invoices });
});

router.get("/customers", async (req, res) => {
  const [from, to] = range(req);
  const customers = await query("SELECT name FROM customers");
  const out = [];
  for (const c of customers) {
    const quotes = await query("SELECT * FROM quotations WHERE customer = ? AND status='Approved' AND fee_type='Professional Fee' AND DATE(created_at) BETWEEN ? AND ?", [c.name, from, to]);
    const parsedQuotes = quotes.map((q) => ({ ...quoteTotal(q.items, q.order_discount, q.order_discount_type) }));
    const invoices = await query("SELECT * FROM invoices WHERE customer = ? AND fee_type='Professional Fee' AND DATE(created_at) BETWEEN ? AND ?", [c.name, from, to]);
    const payments = await query("SELECT SUM(amount) AS s FROM invoice_payments WHERE invoice_id IN (SELECT id FROM invoices WHERE customer = ?)", [c.name]);
    const jobs = await query("SELECT COUNT(*) AS c FROM job_cards WHERE customer = ? AND DATE(created_at) BETWEEN ? AND ?", [c.name, from, to]);
    const invoiced = invoices.reduce((a, i) => a + Number(i.amount), 0);
    const quotedValue = parsedQuotes.reduce((a, q) => a + q.total, 0);
    if (quotedValue || invoiced || jobs[0].c) out.push({ customer: c.name, quotedValue, invoiced, paid: Number(payments[0].s || 0), jobCards: jobs[0].c });
  }
  res.json(out.sort((a, b) => b.invoiced - a.invoiced));
});

router.get("/user-base", async (req, res) => {
  const users = await query("SELECT * FROM users");
  res.json(users);
});

router.get("/attendance-hr", async (req, res) => {
  const [from, to] = range(req);
  const users = await query("SELECT id, name, dept, leave_balance FROM users WHERE active = 1");
  const out = [];
  for (const u of users) {
    const att = await query("SELECT status, COUNT(*) AS c FROM attendance WHERE user_id = ? AND date BETWEEN ? AND ? GROUP BY status", [u.id, from, to]);
    // A Holiday counts toward the rate the same as Present — it's a fully paid day with no
    // deduction, not a miss, so it shouldn't drag down someone's attendance rate.
    const present = (att.find((a) => a.status === "Present")?.c || 0) + (att.find((a) => a.status === "Holiday")?.c || 0);
    const marked = att.reduce((a, x) => a + x.c, 0);
    const pending = await query("SELECT COUNT(*) AS c FROM leave_requests WHERE user_id = ? AND status = 'Pending'", [u.id]);
    out.push({ ...u, attendanceRate: marked ? Math.round((present / marked) * 100) : null, pendingLeave: pending[0].c });
  }
  res.json(out);
});

router.get("/operations", async (req, res) => {
  const [from, to] = range(req);
  const rows = await query("SELECT * FROM job_cards WHERE DATE(created_at) BETWEEN ? AND ?", [from, to]);
  const completed = rows.filter((r) => r.status === "Completed").length;
  res.json({
    created: rows.length,
    completed,
    cancelled: rows.filter((r) => r.status === "Cancelled").length,
    completionRate: rows.length ? Math.round((completed / rows.length) * 100) : 0,
    rows,
  });
});

module.exports = router;
