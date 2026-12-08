require("dotenv").config();

// Last-resort safety net for anything express-async-errors can't reach (a rejection outside a
// request handler — a timer callback, an event listener, a floating promise). Without this, such
// an error crashes the process silently: no log line, nothing pointing at the cause, just a gap
// until the host's process supervisor notices and restarts it — which is exactly what "server
// randomly down for a few minutes" looks like from the outside. Logging then exiting (rather than
// trying to keep running) is deliberate: past this point the process is in an undefined state, so
// a clean restart is safer than limping on — but now the restart comes with a stack trace in the
// log telling us what actually broke.
process.on("uncaughtException", (err) => {
  console.error("[FATAL] Uncaught exception — restarting:", err);
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  console.error("[FATAL] Unhandled promise rejection — restarting:", reason);
  process.exit(1);
});

const express = require("express");
// Patches Express's router so a rejected promise from an `async (req, res) => {...}` handler is
// forwarded to the error-handling middleware below, instead of becoming an unhandled rejection
// that crashes the whole process (Express 4 does not await async handlers on its own).
require("express-async-errors");
const cors = require("cors");
const path = require("path");
const cron = require("node-cron");

const app = express();
app.use(cors());
app.use(express.json({ limit: "5mb" }));
app.use("/uploads", express.static(path.join(__dirname, process.env.UPLOAD_DIR || "uploads")));

// Every /api response is dynamic — without this, some browsers (Safari in particular) will
// silently serve a stale cached GET response after a POST/PATCH/DELETE elsewhere, making the
// UI look like it "didn't update" even though the write succeeded.
app.use("/api", (req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

app.get("/api/health", (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

app.use("/api/auth", require("./src/routes/auth.routes"));
app.use("/api/users", require("./src/routes/users.routes"));
app.use("/api/leads", require("./src/routes/leads.routes"));
app.use("/api/deals", require("./src/routes/deals.routes"));
app.use("/api/quotations", require("./src/routes/quotations.routes"));
app.use("/api/sales-orders", require("./src/routes/salesOrders.routes"));
app.use("/api/invoices", require("./src/routes/invoices.routes"));
app.use("/api/customers", require("./src/routes/customers.routes"));
app.use("/api/public/onboarding", require("./src/routes/publicOnboarding.routes")); // no requireAuth — public form-fill link
app.use("/api/public/employee-onboarding", require("./src/routes/publicEmployeeOnboarding.routes")); // no requireAuth — public invite link
app.use("/api/job-cards", require("./src/routes/jobCards.routes"));
app.use("/api/tasks", require("./src/routes/tasks.routes"));
app.use("/api/task-templates", require("./src/routes/taskTemplates.routes"));
app.use("/api/sales-tasks", require("./src/routes/salesTasks.routes"));
app.use("/api/todos", require("./src/routes/todos.routes"));
app.use("/api/subscriptions", require("./src/routes/subscriptions.routes"));
app.use("/api/company-finance", require("./src/routes/companyFinance.routes"));
app.use("/api/tenants", require("./src/routes/tenants.routes"));
app.use("/api/candidates", require("./src/routes/candidates.routes"));
app.use("/api/hr", require("./src/routes/hr.routes"));
app.use("/api/incentives", require("./src/routes/incentives.routes"));
app.use("/api/notifications", require("./src/routes/notifications.routes"));
app.use("/api/reports", require("./src/routes/reports.routes"));
// Registered before the main Data Manager router so its /email-campaigns/... paths are handled here first.
app.use("/api/data-manager/email-campaigns", require("./src/routes/emailCampaigns.routes"));
app.use("/api/data-manager", require("./src/routes/dataManager.routes"));
app.use("/api/settings", require("./src/routes/settings.routes"));
app.use("/api/approval-workflow", require("./src/routes/approvalWorkflow.routes"));
app.use("/api", require("./src/routes/templates.routes")); // /api/services, /api/quotation-templates, /api/checklist-templates
app.use("/api/activities", require("./src/routes/activities.routes"));

// --- Frontend (built React app) ------------------------------------------------------------
// Served from the same Express app/domain as the API, so there's no separate hosting target
// and no CORS to configure. `frontend:build` (npm --prefix frontend run build) produces this.
// Also doubles as the "/" health probe some managed hosting platforms use before finishing
// custom-domain/proxy setup — without SOME 200 response at "/", that check can silently block.
// Vite content-hashes every JS/CSS filename (index-XXXXXXXX.js), so those are safe to cache
// forever — a new build always gets new filenames, never reuses one for different content.
// index.html is the opposite: it's the only thing that references those hashed filenames, so if
// IT gets cached (some browsers apply their own heuristic caching when no header says otherwise —
// Safari in particular, which is why this showed up as "different result on Mac"), a device can
// keep loading an old shell pointing at deleted assets indefinitely, long after a new deploy.
const frontendDist = path.join(__dirname, "frontend", "dist");
// sw.js and the manifest must never be cached either — the same staleness risk as index.html
// applies to the service worker script in particular, since a stuck old SW is even harder for a
// user to self-recover from than a stuck old page.
const NEVER_CACHE = ["index.html", "sw.js", "manifest.webmanifest"];
app.use(express.static(frontendDist, {
  setHeaders: (res, filePath) => {
    res.set("Cache-Control", NEVER_CACHE.some((f) => filePath.endsWith(f)) ? "no-store" : "public, max-age=31536000, immutable");
  },
}));
app.get(/^(?!\/api|\/uploads).*/, (req, res, next) => {
  res.set("Cache-Control", "no-store");
  res.sendFile(path.join(frontendDist, "index.html"), (err) => { if (err) next(); });
});

// Central error handler — keeps stack traces out of API responses in production.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: process.env.NODE_ENV === "production" ? "Something went wrong" : err.message });
});

// --- Scheduled jobs ------------------------------------------------------------------------
// NOTE: if you ever run more than one server instance/process, guard these behind a leader-election
// check or a dedicated worker process so the job doesn't fire once per instance.
if (process.env.NODE_ENV === "production") {
  // Was every 5 minutes; cut back to once a day (07:00 Qatar time, ahead of the business day) to
  // minimize this job's share of the MySQL account's max_connections_per_hour cap (Hostinger
  // shared plan default: 500/hour) — once that's hit, every DB-touching route fails until the
  // hour rolls over, which is what "server down for a few minutes" has looked like before. An
  // explicit timezone keeps "daily" meaning the same wall-clock time regardless of the server's
  // own timezone (see officeHours.js for why nothing else here depends on it either).
  const DAILY_SWEEP_SCHEDULE = "0 7 * * *";
  const DAILY_SWEEP_OPTS = { timezone: "Asia/Qatar" };

  const { checkOverdueLeads } = require("./src/services/leadSlaJobs");
  cron.schedule(DAILY_SWEEP_SCHEDULE, () => checkOverdueLeads().catch((e) => console.error("Cron lead-SLA sweep failed", e)), DAILY_SWEEP_OPTS);
  console.log("Lead Assignment Manager SLA sweep scheduled (daily at 07:00 Qatar time).");

  const { checkDueReminders } = require("./src/services/todoReminderJob");
  cron.schedule(DAILY_SWEEP_SCHEDULE, () => checkDueReminders().catch((e) => console.error("Cron to-do reminder sweep failed", e)), DAILY_SWEEP_OPTS);
  console.log("My To-Do List reminder sweep scheduled (daily at 07:00 Qatar time).");

  const { checkChequeDeposits, checkSoftwareRenewals } = require("./src/services/companyFinanceJobs");
  cron.schedule(DAILY_SWEEP_SCHEDULE, () => checkChequeDeposits().catch((e) => console.error("Cron cheque-deposit sweep failed", e)), DAILY_SWEEP_OPTS);
  cron.schedule(DAILY_SWEEP_SCHEDULE, () => checkSoftwareRenewals().catch((e) => console.error("Cron software-renewal sweep failed", e)), DAILY_SWEEP_OPTS);
  console.log("Company Finance reminder sweeps scheduled (daily at 07:00 Qatar time).");

  const { checkFollowUpReminders } = require("./src/services/leadFollowUpReminderJob");
  cron.schedule(DAILY_SWEEP_SCHEDULE, () => checkFollowUpReminders().catch((e) => console.error("Cron lead follow-up reminder sweep failed", e)), DAILY_SWEEP_OPTS);
  console.log("Lead follow-up reminder sweep scheduled (daily at 07:00 Qatar time).");

  // Not a cron sweep: bulk email campaigns run on their own per-campaign timers (random gaps
  // between sends, no idle DB polling). This just re-arms whatever was mid-run before a restart/deploy.
  const { resumeRunningCampaigns } = require("./src/services/emailCampaignWorker");
  resumeRunningCampaigns()
    .then((n) => console.log(`Bulk email campaigns: resumed ${n} running campaign(s).`))
    .catch((e) => console.error("Failed to resume bulk email campaigns", e));
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Address Gateway backend listening on port ${PORT}`));
