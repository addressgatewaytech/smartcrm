-- Address Gateway CRM & Workflow Platform — MySQL schema
-- Run this once against an empty database (Hostinger hPanel > Databases > phpMyAdmin, or `npm run db:migrate`).
-- Uses JSON columns for nested lists (items, checklist, docs, roles, audience, etc.) to keep the
-- shape close to the existing frontend/prototype, while keeping anything filtered/joined-on as a real column.

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- Backs the branded, sequential Lead/Deal/Quotation/Sales Order/Invoice IDs (AGBSLS10100,
-- AGBSDS10100, AGBSQS10100, AGBSSO10100, AGBSIN10100, ...) — a dedicated row per entity with
-- SELECT ... FOR UPDATE gives atomic increments under concurrent requests, unlike an in-process
-- counter (which also resets on every redeploy). Sales orders/invoices created before this format
-- existed keep their old SO-/INV- random IDs — only new ones get the branded sequential format.
CREATE TABLE IF NOT EXISTS id_counters (
  entity     VARCHAR(20) PRIMARY KEY,
  next_value INT NOT NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- USERS / STAFF / ROLES
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            VARCHAR(20)  PRIMARY KEY,
  name          VARCHAR(150) NOT NULL,
  email         VARCHAR(190) UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  roles         JSON         NOT NULL,            -- e.g. ["sales_exec"] — a user can hold multiple roles
  dept          VARCHAR(100),
  initials      VARCHAR(5),
  designation   VARCHAR(200),                     -- derived (roles joined) but cached for display/reports
  -- Simple Admin-set tag, independent of roles/HR fields: Management-tagged users are excluded
  -- from assignee pickers (Job Cards, Tasks, Lead Assignment) since they oversee/approve work
  -- rather than being handed it directly. Guest is excluded from assignee pickers unconditionally
  -- (unlike Management, which still assigns if they hold an operational role) and defaults to
  -- list_as_employee = 0, below, since a guest isn't real staff — see isAssignable, ui.jsx.
  category      ENUM('Management','Staff','Guest') NOT NULL DEFAULT 'Staff',
  -- Photo bytes live in the DB, not on disk under uploads/ — this app's host redeploys on every
  -- git push and doesn't preserve files written outside of git, so anything saved to uploads/
  -- in production gets wiped on the next deploy. photo_url just holds the serving URL
  -- (/api/users/:id/photo?v=...) for cache-busting after a re-upload.
  photo_url     VARCHAR(500),
  photo_data    LONGBLOB,
  photo_mime    VARCHAR(50),
  leave_balance INT DEFAULT 21,
  active        TINYINT(1) DEFAULT 1,
  joined_date   DATE,
  date_of_birth DATE,
  nationality   VARCHAR(100),
  emp_code      VARCHAR(20),                        -- HR employee code, e.g. AGBS001 — from the HR spreadsheet, not the login id
  qid_type      VARCHAR(100),                        -- QID sponsor/category from the HR spreadsheet, e.g. "Personal", "AGBS" — not a document, so it doesn't belong in staff_docs
  mobile_n      VARCHAR(30),                        -- HR spreadsheet's "N Mobile" / "P Mobile" / "C Mobile" columns — kept under their
  mobile_p      VARCHAR(30),                        -- source labels since which is home/personal/company isn't documented anywhere
  mobile_c      VARCHAR(30),
  -- One Google Cloud (Drive) folder link per person — distinct from staff_docs.cloud_link, which
  -- is per individual document. Admin-tier and HR only (see PATCH /users/:id/cloud-link).
  cloud_link    VARCHAR(500),
  -- Opt-out, not opt-in: defaults to 1 so every existing/new login account keeps showing up in
  -- HR's Team/Attendance/Payroll lists exactly like before this column existed. Admin unticks it
  -- per-account (Users & Roles) for logins that aren't really staff — a vendor/system account —
  -- without needing to deactivate (which would also lock them out of signing in).
  list_as_employee TINYINT(1) NOT NULL DEFAULT 1,
  -- Opt-in, not opt-out (unlike list_as_employee above): defaults to 0 so every existing/new
  -- account keeps showing up in the monthly salary Payroll report exactly like before this column
  -- existed. Admin ticks it per-account (Users & Roles) for staff who are paid on the Sales
  -- Incentive model instead of a fixed salary, so they don't get a (wrong, $0) Payroll row — they
  -- still show up in Team/Attendance normally, only Payroll is affected.
  payroll_exempt TINYINT(1) NOT NULL DEFAULT 0,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Forgot-password flow: emailed 6-digit codes, short-lived and single-use.
CREATE TABLE IF NOT EXISTS password_reset_otps (
  id          VARCHAR(20) PRIMARY KEY,
  user_id     VARCHAR(20) NOT NULL,
  otp_code    VARCHAR(10) NOT NULL,
  expires_at  TIMESTAMP NOT NULL,
  used        TINYINT(1) DEFAULT 0,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Explicit, per-user module access — the source of truth for both nav visibility and (for
-- can_view) actual API access, replacing role-array matching against NAV items. A user can hold
-- several roles at once, but this table answers "what can this specific person access" directly,
-- without having to reason through which of their roles grants what. No row for a module = no
-- access at all. can_add/can_edit/can_delete are captured now for a future per-action rollout —
-- only can_view is enforced today (see requireModuleView in src/middleware/roles.js). Admin-tier
-- users (super_admin/admin/admin_exec) bypass this table entirely and always see everything.
CREATE TABLE IF NOT EXISTS user_module_permissions (
  user_id     VARCHAR(20) NOT NULL,
  module      VARCHAR(40) NOT NULL,   -- matches a NAV item's `key` in frontend/src/App.jsx, e.g. "leads", "invoices"
  can_view    TINYINT(1) NOT NULL DEFAULT 0,
  can_add     TINYINT(1) NOT NULL DEFAULT 0,
  can_edit    TINYINT(1) NOT NULL DEFAULT 0,
  can_delete  TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, module),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Status codes match the company's monthly payroll-attendance sheet (P/SL/A.Leave/Lay Off/HF/A).
-- Friday (the weekly day off) is never stored here — it's derived purely from the date's
-- day-of-week wherever the grid is shown/exported, same as any other calendar fact.
CREATE TABLE IF NOT EXISTS attendance (
  id          VARCHAR(30) PRIMARY KEY,
  user_id     VARCHAR(20) NOT NULL,
  date        DATE NOT NULL,
  status      ENUM('Present','Sick Leave','Annual Leave','Lay Off','Half Day','Absent','Holiday') NOT NULL DEFAULT 'Present',
  in_time     VARCHAR(8),
  out_time    VARCHAR(8),
  marked_by   VARCHAR(20),
  UNIQUE KEY uniq_user_date (user_id, date),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- One salary structure per employee — the inputs behind the monthly payroll report (Gross/Net Pay
-- = these components prorated against the month's attendance; see src/utils/payrollCalc.js).
-- No history table (unlike Sales Incentives' user_plan_history) since a salary change here is
-- meant to apply to the current/next payroll run, not retroactively recompute past months, which
-- are generated and handed off (as PDF/Excel) at the time, not recalculated later.
CREATE TABLE IF NOT EXISTS employee_salary (
  user_id         VARCHAR(20) PRIMARY KEY,
  basic_salary    DECIMAL(10,2) NOT NULL DEFAULT 0,
  hra             DECIMAL(10,2) NOT NULL DEFAULT 0,
  transport       DECIMAL(10,2) NOT NULL DEFAULT 0,
  food_allowance  DECIMAL(10,2) NOT NULL DEFAULT 0,
  other_allowance DECIMAL(10,2) NOT NULL DEFAULT 0,
  updated_by      VARCHAR(20),
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Digital version of the company's paper "Employee Details Form" — one row per employee (like
-- employee_salary above), editable while Draft/Rejected, reviewed/approved by an admin before the
-- matching PDF (src/utils/employeeOnboardingPdf.js) becomes downloadable for a physical
-- employee+manager signature. Repeating sections are JSON columns, same convention as
-- onboarding_forms' companyNames/activities/partners/visas — these are never filtered/reported on
-- independently, just rendered back into the form/PDF. The employee's photo isn't duplicated here;
-- both the profile page and the PDF read the existing users.photo_data.
CREATE TABLE IF NOT EXISTS employee_onboarding (
  user_id                  VARCHAR(20) PRIMARY KEY,
  first_name               VARCHAR(100),
  middle_name              VARCHAR(100),
  last_name                VARCHAR(100),
  father_name              VARCHAR(150),
  mother_name              VARCHAR(150),
  religion                 VARCHAR(50),
  gender                   ENUM('Male','Female'),
  marital_status           ENUM('Single','Married'),
  pregnant                 ENUM('Yes','No'),
  spouse_name              VARCHAR(150),
  spouse_dob               DATE,
  mother_maiden_name       VARCHAR(150),
  passport_number          VARCHAR(50),
  passport_issue_date      DATE,
  passport_issue_place     VARCHAR(100),
  passport_expiry_date     DATE,
  visa_status              ENUM('Visit/Tourist','Resident'),
  visa_sponsorship         VARCHAR(100),
  noc_available            ENUM('Yes','No'),
  resident_visa_no         VARCHAR(50),
  resident_visa_expiry     DATE,
  qatar_address            VARCHAR(255),
  qatar_po_box             VARCHAR(50),
  qatar_telephone          VARCHAR(30),
  home_address             VARCHAR(255),
  home_city                VARCHAR(100),
  home_zip                 VARCHAR(20),
  home_po_box              VARCHAR(50),
  home_country             VARCHAR(100),
  home_tele_mobile         VARCHAR(30),
  dependents               JSON,   -- [{name, relationship, dob, occupation}]
  education                JSON,   -- [{school, placeCountry, fromYear, toYear, certificate, specialization}]
  languages                JSON,   -- [{language, understand, write, speak}] (Fair/Good/Excellent each)
  computer_skills          JSON,   -- [{program, level}] (Fair/Proficient/Highly Proficient)
  training                 JSON,   -- [{course, conductedBy, fromDate, toDate, description}]
  emergency_contacts       JSON,   -- [{name, relationship, address, contactNumber}]
  references_json          JSON,   -- [{name, contactNo, email, relationship}]
  criminal_charges         ENUM('Yes','No'),
  criminal_charges_detail  TEXT,
  relocation_objection     ENUM('Yes','No'),
  relocation_reason        TEXT,
  reference_check_consent  ENUM('Yes','No'),
  relatives_at_company     ENUM('Yes','No'),
  relatives_detail         TEXT,
  status                   ENUM('Draft','Submitted','Approved','Rejected') NOT NULL DEFAULT 'Draft',
  submitted_at             TIMESTAMP NULL,
  decided_by               VARCHAR(20),
  decided_at               TIMESTAMP NULL,
  rejection_reason         TEXT,
  -- Random per-employee token for the unauthenticated invite link (see
  -- publicEmployeeOnboarding.routes.js) — admin generates/emails it so a brand-new hire can fill
  -- this in before they have (or need) CRM login credentials. Same pattern as onboarding_forms.token.
  invite_token             VARCHAR(64) UNIQUE,
  updated_at               TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS leave_requests (
  id           VARCHAR(20) PRIMARY KEY,
  user_id      VARCHAR(20) NOT NULL,
  type         ENUM('Annual','Sick','Unpaid','Emergency') NOT NULL,
  start_date   DATE NOT NULL,
  end_date     DATE NOT NULL,
  reason       TEXT,
  status       ENUM('Pending','Approved','Rejected') DEFAULT 'Pending',
  requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  decided_by   VARCHAR(20),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Punch (missing attendance) correction requests. Business rules enforced in app code:
--  - max 3 per user per calendar month
--  - must be requested by 11:30 the day after `date`
CREATE TABLE IF NOT EXISTS punch_requests (
  id           VARCHAR(20) PRIMARY KEY,
  user_id      VARCHAR(20) NOT NULL,
  date         DATE NOT NULL,
  in_time      VARCHAR(8),
  out_time     VARCHAR(8),
  reason       TEXT NOT NULL,
  status       ENUM('Pending','Approved','Rejected') DEFAULT 'Pending',
  requested_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  decided_by   VARCHAR(20),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS staff_docs (
  id         VARCHAR(30) PRIMARY KEY,
  user_id    VARCHAR(20) NOT NULL,
  type       VARCHAR(100) NOT NULL,
  number     VARCHAR(100),
  expiry     DATE,
  cloud_link VARCHAR(500),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Approval Process Workflow (Users & Roles): which designations are allowed to approve each
-- fixed approval type (quotation_discount, job_card_signoff, leave_request, punch_request) — a
-- flat allow-list per type, independent of any reporting hierarchy. approver_designations is a
-- JSON array of designation strings; an empty/missing row means only the built-in role gate
-- (Sales Manager, Accounts, HR, Admin-tier — see each route) can approve that type.
CREATE TABLE IF NOT EXISTS approval_type_assignments (
  approval_type         VARCHAR(50) PRIMARY KEY,
  approver_designations JSON NOT NULL,
  updated_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- SERVICES (admin-extensible list used across Leads/Deals/Quotations/Job Cards)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS services (
  name VARCHAR(150) PRIMARY KEY
) ENGINE=InnoDB;

-- Internal delivery cost per service (what the business pays, distinct from what's charged to the
-- client) — e.g. Office Space Assistance always costs 2,000 QAR. Subtracted once per transaction
-- (flat, not scaled by line quantity) from a quotation's Professional Fee to get true Business
-- Volume. Defaults to 0 for any service with no row here.
CREATE TABLE IF NOT EXISTS service_costs (
  service VARCHAR(150) PRIMARY KEY,
  cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  FOREIGN KEY (service) REFERENCES services(name) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Reusable line items for building quotations (e.g. "Issue New CR", "Add Signing Authority") —
-- picking one prefills description/note/price/feeType on a quotation line, still fully editable
-- per quotation. Optional `service` scopes an item to only show when that service is selected;
-- left null it shows everywhere. Soft-deleted (active=0), not hard-deleted, since it's a price
-- list staff build up over time — unlike `services` above, nothing else references these by FK.
CREATE TABLE IF NOT EXISTS item_catalog (
  id          VARCHAR(20) PRIMARY KEY,
  name        VARCHAR(200) NOT NULL,
  description VARCHAR(300) NOT NULL,
  note        VARCHAR(300),
  fee_type    ENUM('Professional Fee','Government Fee') NOT NULL DEFAULT 'Government Fee',
  price       DECIMAL(10,2) NOT NULL DEFAULT 0,
  service     VARCHAR(150),
  active      TINYINT(1) NOT NULL DEFAULT 1,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS checklist_templates (
  service VARCHAR(150) PRIMARY KEY,
  steps   JSON NOT NULL,   -- array of strings
  FOREIGN KEY (service) REFERENCES services(name) ON DELETE CASCADE
) ENGINE=InnoDB;

-- One template per service (not per fee type) — a service's Government Fee line items live
-- alongside its Professional Fee ones in the same `items` array, tagged per-item via an optional
-- "feeType" key (defaults to Professional Fee when absent), matching how quotations themselves
-- represent mixed fee types since the single-quotation-model change.
CREATE TABLE IF NOT EXISTS quotation_templates (
  service      VARCHAR(150) PRIMARY KEY,
  subject      VARCHAR(500),
  items        JSON NOT NULL,      -- [{category, service, description, note, qty, price, discountPct, feeType?}]
  notes        TEXT,
  terms        TEXT,
  order_discount DECIMAL(12,2) DEFAULT 0,
  -- Whether order_discount above is a flat QAR amount or a percentage of the (post-item-discount)
  -- subtotal — see the matching column on quotations for how it's actually applied.
  order_discount_type ENUM('amount','percent') DEFAULT 'amount',
  bank         TEXT,
  footer_note  TEXT,
  FOREIGN KEY (service) REFERENCES services(name) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- LEADS / DEALS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS leads (
  id             VARCHAR(20) PRIMARY KEY,
  name           VARCHAR(150) NOT NULL,
  company        VARCHAR(200) NOT NULL,
  phone          VARCHAR(50),
  email          VARCHAR(190),
  reference      VARCHAR(255),
  source         VARCHAR(100),
  service        VARCHAR(150),
  owner          VARCHAR(20),
  status         ENUM('New','Contacted','Follow-up Scheduled','Interested','Not Interested','Qualified','Unqualified','Converted') DEFAULT 'New',
  next_follow_up DATE,
  -- Who created the lead — distinguishes a sales rep's own self-sourced lead (owner = creator,
  -- never gets an SLA) from a lead the Lead Manager brought in for central distribution (starts
  -- unassigned, only appears in the Lead Assignment Manager page, gets the SLA once assigned).
  created_by     VARCHAR(20),
  -- Lead Assignment Manager SLA: assigned_at is stamped only when a Lead Manager/admin-created
  -- lead gets an owner (at creation or via /:id/assign) — never for a rep's own self-sourced
  -- lead. sla_due_at is assigned_at + 5 min if that falls in office hours (9am-5pm), else 9am the
  -- next working day (see src/utils/officeHours.js). sla_violated is set once, the first time a
  -- cron sweep finds the deadline passed with no lead_followups row at/after assigned_at — a
  -- permanent performance record, not recomputed retroactively if a follow-up is logged late.
  assigned_at    TIMESTAMP NULL,
  sla_due_at     DATETIME NULL,
  sla_violated   TINYINT(1) DEFAULT 0,
  -- Whether the owner has already been reminded about the CURRENT next_follow_up date (see
  -- checkFollowUpReminders in src/services/leadFollowUpReminderJob.js). Reset to 0 every time
  -- next_follow_up itself changes (PATCH /:id, POST /:id/follow-up), so scheduling a new
  -- follow-up date always gets its own fresh reminder rather than staying silently "already sent".
  follow_up_reminder_sent TINYINT(1) DEFAULT 0,
  -- Links this lead's free-text `company` to its real Customer profile (resolved/created at
  -- POST time via findOrCreateCustomer) — nullable so pre-existing rows keep working unlinked
  -- until backfilled. Lets a customer name correction cascade here instead of going stale.
  customer_id    VARCHAR(20) NULL,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (owner) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS lead_followups (
  id      VARCHAR(20) PRIMARY KEY,
  lead_id VARCHAR(20) NOT NULL,
  note    TEXT,
  outcome VARCHAR(100),
  at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS deals (
  id             VARCHAR(20) PRIMARY KEY,
  lead_id        VARCHAR(20),
  customer       VARCHAR(200) NOT NULL,
  service        VARCHAR(150),
  value          DECIMAL(12,2) DEFAULT 0,
  owner          VARCHAR(20),
  stage          ENUM('Open','Quotation Sent','Won','Lost') DEFAULT 'Open',
  expected_close DATE,
  won_at         TIMESTAMP NULL,                    -- set whenever stage becomes 'Won' — drives the Dashboard's "today's closed deals" section
  customer_id    VARCHAR(20) NULL,                  -- see leads.customer_id
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL,
  FOREIGN KEY (owner) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- CUSTOMERS / KYC
-- ---------------------------------------------------------------------------
-- id: branded sequential format (AGBSCU10100, ...), same as Leads/Deals/Quotations/etc. —
-- customers created before this format existed keep their old CU-xxxxx random ids.
CREATE TABLE IF NOT EXISTS customers (
  id           VARCHAR(20) PRIMARY KEY,
  name         VARCHAR(200) NOT NULL,
  type         ENUM('Company','Individual') DEFAULT 'Company',
  contact      VARCHAR(150),
  phone        VARCHAR(50),
  landline     VARCHAR(50),
  contact_mobile VARCHAR(50),
  email        VARCHAR(190),
  address      VARCHAR(500),
  company_size ENUM('Up to 10 Employees','Up to 30 Employees','Up to 100 Employees','Up to 200 Employees'),
  -- Can only become 'Active' once this customer's CR, CP, and EC documents (customer_docs.type)
  -- each have an expiry date filled in — enforced in PATCH /:id, not here, since a DB constraint
  -- can't see across tables. Every existing customer starts Pending regardless of how complete
  -- their KYC already looked under the old free-text document types (see the one-off backfill
  -- that normalized historical type spellings to the canonical CR/CP/EC before this shipped).
  status       ENUM('Active','Administrative Block','Scarified/Closed','Pending') NOT NULL DEFAULT 'Pending',
  -- NULL = auto-computed in GET /customers (does this customer have a Sales Order/Invoice/Job
  -- Card yet?). Set to either value to manually pin the category regardless of that computation —
  -- e.g. a customer who should count as a real Address Gateway Customer before the paperwork
  -- catches up, or the reverse. Cleared back to NULL (resuming auto) via PATCH /:id.
  category_override ENUM('Address Gateway Customers','Others') NULL DEFAULT NULL,
  -- NULL = auto-computed in GET /customers (most recent lead's owner, falling back to most recent
  -- deal, falling back to created_by — see ownerFor there). Set to a users.id to manually reassign
  -- the Sales Person shown/exported regardless of that computation. Cleared back to NULL (resuming
  -- auto) via PATCH /:id.
  sales_person_override VARCHAR(20) NULL,
  -- Who directly added this customer (via the "New customer" button, not via a lead/deal) — the
  -- fallback ownership signal in GET /customers for a customer with no traceable lead/deal, so its
  -- creator doesn't lose visibility of their own record. NULL for customers predating this column,
  -- or created through the lead/deal pipeline (findOrCreateCustomer), which don't set it.
  created_by   VARCHAR(20) NULL,
  -- One shared cloud storage link for this customer's whole KYC set (Drive/OneDrive/SharePoint
  -- folder) — replaces per-document links on customer_docs.cloud_link below, which meant
  -- re-pasting a different file link for every single document instead of one folder link.
  cloud_link   VARCHAR(500) NULL,
  -- When this company's CR (Commercial Registration) was first opened — manually entered, since
  -- nothing else in the system tracks it. Drives the yearly audit requirement below: a company
  -- opened before July 1 of a given year must submit an audit for that year (see customer_audits).
  cr_opened_at DATE NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (sales_person_override) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- One row per customer per year a yearly audit applies to. Whether a year applies at all is
-- computed from customers.cr_opened_at (CR opened before July 1 of that year), not stored here —
-- this table only tracks the submission status once that requirement exists, so the same
-- Jan 1 - Apr 30 submission-window rule works unchanged every year without a schema change.
CREATE TABLE IF NOT EXISTS customer_audits (
  id           VARCHAR(30) PRIMARY KEY,
  customer_id  VARCHAR(20) NOT NULL,
  year         INT NOT NULL,
  status       ENUM('Pending','Submitted','Not Required') NOT NULL DEFAULT 'Pending',
  submitted_at DATE NULL,
  note         VARCHAR(500),
  updated_by   VARCHAR(20) NULL,
  updated_at   TIMESTAMP NULL,
  UNIQUE KEY uniq_customer_year (customer_id, year),
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_docs (
  id          VARCHAR(30) PRIMARY KEY,
  customer_id VARCHAR(20) NOT NULL,
  type        VARCHAR(100) NOT NULL,
  number      VARCHAR(100),
  expiry      DATE,
  cloud_link  VARCHAR(500),   -- superseded by customers.cloud_link above; kept for historical rows, no longer written to
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_staff (
  id          VARCHAR(30) PRIMARY KEY,
  customer_id VARCHAR(20) NOT NULL,
  name        VARCHAR(150),
  designation VARCHAR(150),
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_staff_docs (
  id               VARCHAR(30) PRIMARY KEY,
  customer_staff_id VARCHAR(30) NOT NULL,
  type             VARCHAR(100) NOT NULL,
  number           VARCHAR(100),
  expiry           DATE,
  cloud_link       VARCHAR(500),
  FOREIGN KEY (customer_staff_id) REFERENCES customer_staff(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- QUOTATIONS -> SALES ORDERS -> INVOICES
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS quotations (
  id               VARCHAR(20) PRIMARY KEY,
  deal_id          VARCHAR(20),
  customer         VARCHAR(200) NOT NULL,
  -- Historical/whole-document fee type. New quotations are always created as 'Professional Fee'
  -- even when they contain Government Fee line items internally (see items.feeType below) — this
  -- column only still holds 'Government Fee' for quotations created before line items were tagged
  -- individually, so old standalone Government Fee quotations (never converted to a Sales Order,
  -- excluded from business volume) keep behaving exactly as before.
  fee_type         ENUM('Professional Fee','Government Fee') DEFAULT 'Professional Fee',
  -- Color theme for the on-screen preview and the generated PDF — see THEMES in
  -- src/utils/quotationPdf.js for what each one actually looks like.
  theme            ENUM('charcoal','teal','gold') DEFAULT 'charcoal',
  subject          VARCHAR(500),
  items            JSON NOT NULL,     -- [{category, service, description, note, qty, price, discountPct, feeType}] — feeType is optional per item ('Professional Fee' | 'Government Fee'); missing means "inherit the quotation's own fee_type" (pre-existing rows)
  order_discount   DECIMAL(12,2) DEFAULT 0,
  -- Whether order_discount is a flat QAR amount subtracted once from the subtotal, or a percentage
  -- of it — see quoteTotal in src/utils/helpers.js for the actual math. Missing/NULL (pre-existing
  -- rows) behaves exactly as before: a flat amount.
  order_discount_type ENUM('amount','percent') DEFAULT 'amount',
  -- Which subscription_tiers.tier_name (Basic/Standard/Silver/Gold, ...) this quotation is for —
  -- only meaningful when the service has structured tiers (see the Package picker in
  -- QuoteBuilderModal, App.jsx). NULL for every other service, and for quotations predating this
  -- column. Carried forward into sales_orders and job_cards at each pipeline step so a completed
  -- Growth Partner Program job card always knows which package to create the subscription for,
  -- without guessing from price or free-text parsing the subject line.
  package_tier     VARCHAR(50) NULL,
  bank             TEXT,
  footer_note      TEXT,
  notes            TEXT,
  terms            TEXT,
  status           ENUM('Draft','Pending Manager Approval','Sent','Under Negotiation','Client Accepted','Approved','Rejected','Expired') DEFAULT 'Draft',
  valid_till       DATE,
  owner            VARCHAR(20),
  favorite         TINYINT(1) DEFAULT 0,
  emailed_to_client TINYINT(1) DEFAULT 0,
  emailed_at       TIMESTAMP NULL,
  email_cc         JSON,              -- array of internal user names cc'd
  customer_id      VARCHAR(20) NULL,  -- see leads.customer_id
  created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE SET NULL,
  FOREIGN KEY (owner) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales_orders (
  id             VARCHAR(20) PRIMARY KEY,
  quotation_id   VARCHAR(20) NOT NULL,
  customer       VARCHAR(200) NOT NULL,
  service        VARCHAR(150),
  fee_type       ENUM('Professional Fee','Government Fee') DEFAULT 'Professional Fee',
  amount         DECIMAL(12,2) NOT NULL,
  -- Since a quotation can now mix Professional Fee and Government Fee line items in one document
  -- (see quotations.items), the rolled-up `amount` above is the full client-billed total, while
  -- this is just the Professional Fee portion — the only part that counts toward business volume,
  -- pipeline value, and incentives. Equals `amount` for a pure Professional Fee order.
  professional_fee_amount DECIMAL(12,2) DEFAULT 0,
  order_discount DECIMAL(12,2) DEFAULT 0,
  package_tier   VARCHAR(50) NULL, -- carried forward from quotations.package_tier — see there
  customer_id    VARCHAR(20) NULL,  -- see leads.customer_id
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoices (
  id                VARCHAR(20) PRIMARY KEY,
  sales_order_id    VARCHAR(20) NULL,          -- nullable: subscription-generated invoices have no sales order
  subscription_id   VARCHAR(20) NULL,
  customer          VARCHAR(200) NOT NULL,
  -- Denormalized snapshot, same pattern as `customer` above — copied from sales_orders.service at
  -- onboard time, or from the subscription's plan_name for a subscription-billed invoice (neither
  -- has a live row to join back through once created; a sales order/subscription is never renamed).
  service           VARCHAR(150) NULL,
  fee_type          ENUM('Professional Fee','Government Fee') DEFAULT 'Professional Fee',
  amount            DECIMAL(12,2) NOT NULL,
  professional_fee_amount DECIMAL(12,2) DEFAULT 0,  -- see sales_orders.professional_fee_amount
  status            ENUM('Sent','Partially Paid','Paid','Overdue') DEFAULT 'Sent',
  due_date          DATE,
  emailed_to_client TINYINT(1) DEFAULT 0,
  emailed_at        TIMESTAMP NULL,
  email_cc          JSON,
  customer_id       VARCHAR(20) NULL,  -- see leads.customer_id
  -- Optional "expect the rest on..." reminder, set from Record Payment or edited standalone (see
  -- PATCH /invoices/:id/next-payment) — shown on the Customer SOA and is what a sales/accounts
  -- person uses to know when to chase the remaining balance next. Independent of status/balance;
  -- left in place even after the invoice is fully paid, it just stops being shown.
  next_payment_amount DECIMAL(12,2) NULL,
  next_payment_date   DATE NULL,
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sales_order_id) REFERENCES sales_orders(id) ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoice_payments (
  id         VARCHAR(30) PRIMARY KEY,
  invoice_id VARCHAR(20) NOT NULL,
  amount     DECIMAL(12,2) NOT NULL,
  -- How this one payment splits across the invoice's two fee types — only meaningful (and only
  -- ever asked for in the UI) when the invoice mixes Professional Fee and Government Fee; for a
  -- pure invoice of either kind, the backend fills both in itself (see POST /:id/payments). Always
  -- sum to `amount`. Introduced so a payment that's mostly a Government Fee pass-through doesn't
  -- silently read as Professional Fee collected — see the pf_amount-based balance everywhere else.
  pf_amount  DECIMAL(12,2) NULL,
  gf_amount  DECIMAL(12,2) NULL,
  mode       VARCHAR(50),
  paid_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  recorded_by VARCHAR(20),
  -- Set together whenever a payment is corrected after the fact (amount/mode/date typo, wrong
  -- entry, etc.) — correction_note is required by the app on every such edit so there's always a
  -- reason on record for why a payment changed after being recorded.
  correction_note VARCHAR(500),
  updated_by VARCHAR(20),
  updated_at TIMESTAMP NULL,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- COMPANY FINANCE (cheques both directions, and the company's own software
-- subscription expenses — distinct from customer_subscriptions below, which is revenue)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS cheques (
  id              VARCHAR(20) PRIMARY KEY,
  direction       ENUM('Incoming','Outgoing') NOT NULL,
  cheque_number   VARCHAR(50) NOT NULL,
  bank_name       VARCHAR(150),
  amount          DECIMAL(12,2) NOT NULL,
  party_name      VARCHAR(200) NOT NULL,   -- customer (Incoming) or payee/vendor (Outgoing)
  purpose         VARCHAR(255),            -- mainly for Outgoing (e.g. "Office rent - August")
  invoice_id      VARCHAR(20) NULL,        -- optional link, Incoming only
  cheque_date     DATE,
  deposit_date    DATE NOT NULL,           -- the reminder trigger date
  status          ENUM('Pending','Deposited','Cleared','Bounced','Cancelled') DEFAULT 'Pending',
  reminder_notified TINYINT(1) DEFAULT 0,
  notes           VARCHAR(500),
  created_by      VARCHAR(20),
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS company_software_subscriptions (
  id              VARCHAR(20) PRIMARY KEY,
  software_name   VARCHAR(150) NOT NULL,
  vendor          VARCHAR(150),
  cost            DECIMAL(12,2) NOT NULL,
  billing_cycle   ENUM('Monthly','Yearly','One-time') DEFAULT 'Yearly',
  renewal_date    DATE NOT NULL,           -- the reminder trigger date
  payment_method  VARCHAR(50),
  status          ENUM('Active','Cancelled') DEFAULT 'Active',
  reminder_notified TINYINT(1) DEFAULT 0,
  -- Per-entry opt-out for the renewal-due reminder email (see checkSoftwareRenewals,
  -- companyFinanceJobs.js) — the in-app notification bell still fires either way; this only
  -- controls whether that reminder also emails the Admin/Accounts audience. Defaults on, matching
  -- every existing subscription's current (always-emailed) behavior.
  email_notify    TINYINT(1) NOT NULL DEFAULT 1,
  notes           VARCHAR(500),
  created_by      VARCHAR(20),
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- JOB CARDS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS job_cards (
  id             VARCHAR(20) PRIMARY KEY,
  sales_order_id VARCHAR(20) NULL,
  customer       VARCHAR(200) NOT NULL,
  service        VARCHAR(150),
  description    VARCHAR(500),
  status         ENUM('Pending Approval','Created','Assigned','In Progress','On Hold','Completed','Cancelled') DEFAULT 'Created',
  priority       ENUM('Low','Normal','High','Urgent') DEFAULT 'Normal',
  target_date    DATE,
  checklist      JSON,           -- [{id, label, done}]
  cancel_reason  TEXT,
  created_by     VARCHAR(20),
  customer_id    VARCHAR(20) NULL,  -- see leads.customer_id
  package_tier   VARCHAR(50) NULL, -- carried forward from sales_orders.package_tier — read when this job completes to auto-create/renew the matching subscription (see /:id/status in jobCards.routes.js)
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (sales_order_id) REFERENCES sales_orders(id) ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS job_card_assignees (
  job_card_id VARCHAR(20) NOT NULL,
  user_id     VARCHAR(20) NOT NULL,
  PRIMARY KEY (job_card_id, user_id),
  FOREIGN KEY (job_card_id) REFERENCES job_cards(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS job_card_status_log (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  job_card_id VARCHAR(20) NOT NULL,
  status      VARCHAR(50) NOT NULL,
  at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  by_user     VARCHAR(20),
  note        VARCHAR(255),
  FOREIGN KEY (job_card_id) REFERENCES job_cards(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- EMPLOYEE TASK MANAGEMENT (internal only — no customer/invoice/quotation link)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tasks (
  id              VARCHAR(20) PRIMARY KEY,     -- AGBSTK10100...
  title           VARCHAR(300) NOT NULL,
  description     TEXT,
  priority        ENUM('Low','Normal','High','Urgent') DEFAULT 'Normal',
  status          ENUM('Assigned','Accepted','In Progress','Pending Approval','Completed','Rejected','Cancelled') DEFAULT 'Assigned',
  due_date        DATE,
  assigned_to     VARCHAR(20),
  department      VARCHAR(100),
  created_by      VARCHAR(20),
  progress_pct    TINYINT UNSIGNED DEFAULT 0,
  submitted_at    TIMESTAMP NULL,
  decided_by      VARCHAR(20),
  decided_at      TIMESTAMP NULL,
  rejection_reason TEXT,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (decided_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Doubles as both the pure status-transition audit trail and the work-notes history
-- (a note-only entry just repeats the task's current status) — same pattern as job_card_status_log.
CREATE TABLE IF NOT EXISTS task_status_log (
  id       INT AUTO_INCREMENT PRIMARY KEY,
  task_id  VARCHAR(20) NOT NULL,
  status   VARCHAR(30) NOT NULL,
  by_user  VARCHAR(20),
  note     TEXT,
  at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Reusable starting points for the Tasks above — admin-managed, one-off pre-fill for the New Task
-- form (title/description/priority/department/due-in-days). Purely a convenience; creating a task
-- from a template still goes through the normal tasks INSERT above, nothing links back to the
-- template afterward.
CREATE TABLE IF NOT EXISTS task_templates (
  id           VARCHAR(20) PRIMARY KEY,     -- TT10100...
  name         VARCHAR(150) NOT NULL,
  department   VARCHAR(100),
  title        VARCHAR(300) NOT NULL,
  description  TEXT,
  priority     ENUM('Low','Normal','High','Urgent') DEFAULT 'Normal',
  due_in_days  INT NULL,
  created_by   VARCHAR(20),
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Per-stage production tracker for Content Creator tasks — runs alongside the tasks.status
-- workflow above (Assigned/Accepted/.../Completed), not a replacement for it. Stage names are not
-- stored here; stage_index 0-8 maps to CONTENT_STAGES in src/utils/contentStages.js (backend) and
-- frontend/src/contentStagesHelpers.js (frontend) — keep both arrays in sync, same convention as
-- ROLE_LABEL across roles.js/ui.jsx. Rows are created automatically (all 9 at once) when a task is
-- assigned to a user holding the content_creator role — see POST /tasks in tasks.routes.js.
CREATE TABLE IF NOT EXISTS task_content_stages (
  task_id       VARCHAR(20) NOT NULL,
  stage_index   TINYINT UNSIGNED NOT NULL,   -- 0-8, fixed order
  target_date   DATE NULL,
  completed_at  TIMESTAMP NULL,
  completed_by  VARCHAR(20) NULL,
  PRIMARY KEY (task_id, stage_index),
  FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
  FOREIGN KEY (completed_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- SALES DAILY TASKS (Sales department only — separate from the generic Tasks above)
-- ---------------------------------------------------------------------------
-- The fixed list of daily prospecting activities and their company-wide targets. 'Manual' sources
-- are logged by the salesperson during the day (see sales_task_daily_log below); 'Auto' sources
-- (Confirmed Sales, Revenue Target) are never logged here at all — they're computed live from
-- sales_orders/invoice_payments at read time, so there's nothing to reset for those.
CREATE TABLE IF NOT EXISTS sales_task_definitions (
  id           VARCHAR(20) PRIMARY KEY,     -- STD10100...
  task_key     VARCHAR(50) NOT NULL UNIQUE, -- stable key, e.g. 'whatsapp_prospects'
  name         VARCHAR(150) NOT NULL,
  metric_type  ENUM('Count','Money') NOT NULL DEFAULT 'Count',
  target       DECIMAL(12,2) NOT NULL,
  source       ENUM('Manual','Auto') NOT NULL DEFAULT 'Manual',
  sort_order   TINYINT UNSIGNED NOT NULL DEFAULT 0,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Per-user daily counters for the 11 Manual activities, keyed by (user, task, day) — same trick as
-- data_user_activity: a new calendar day is simply an unwritten row, so "reset daily" needs no
-- cron job at all. Written via INSERT ... ON DUPLICATE KEY UPDATE from src/routes/salesTasks.routes.js.
CREATE TABLE IF NOT EXISTS sales_task_daily_log (
  user_id         VARCHAR(20) NOT NULL,
  task_def_id     VARCHAR(20) NOT NULL,
  activity_date   DATE NOT NULL,
  completed_count INT NOT NULL DEFAULT 0,
  updated_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, task_def_id, activity_date),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (task_def_id) REFERENCES sales_task_definitions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Personal "My To-Do List" — purely private per-user notes/reminders, separate from the
-- manager-assigned Tasks above (nobody else assigns or approves these; only the owner can
-- see/edit/delete their own). reminder_date is a plain date (no time-of-day); the cron sweep in
-- src/services/todoReminderJob.js fires a notification once per item the day it's due, tracked by
-- reminder_notified so it never re-fires.
CREATE TABLE IF NOT EXISTS todo_items (
  id                VARCHAR(20) PRIMARY KEY,
  user_id           VARCHAR(20) NOT NULL,
  title             VARCHAR(300) NOT NULL,
  done              TINYINT(1) DEFAULT 0,
  reminder_enabled  TINYINT(1) DEFAULT 0,
  reminder_date     DATE NULL,
  reminder_notified TINYINT(1) DEFAULT 0,
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Company-formation "Data Collection Form" — a customer can have several over time (e.g. repeat
-- company formations), each its own permanent record, filled in either by staff directly
-- (Onboarding Form tab on the Customer KYC card) or by the client themselves via an
-- unauthenticated public link (token, unique per form regardless of how many a customer has).
-- Array-shaped sections (company names, activities, partners, visas) are stored as JSON, same
-- convention as quotation line items / job-card checklists.
CREATE TABLE IF NOT EXISTS onboarding_forms (
  id                VARCHAR(20) PRIMARY KEY,
  customer_id       VARCHAR(20) NOT NULL,
  token             VARCHAR(64) NOT NULL UNIQUE,
  -- Set once at creation, fixed for the form's lifetime — an E-commerce License form has no Visa
  -- Details section at all (see OnboardingFormFields), since visas aren't part of that process.
  form_type         ENUM('Company Formation','E-commerce License') NOT NULL DEFAULT 'Company Formation',
  company_names_en  JSON,
  company_names_ar  JSON,
  activities        JSON,
  capital_amount    DECIMAL(14,2),
  legal_status      VARCHAR(50) DEFAULT 'WLL',
  partners          JSON,
  visas             JSON,
  status            ENUM('Draft','Submitted') NOT NULL DEFAULT 'Draft',
  submitted_at      TIMESTAMP NULL,
  created_by        VARCHAR(20),
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- SUBSCRIPTIONS (Plans & Services catalog + customer subscriptions)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subscription_plans (
  name        VARCHAR(150) PRIMARY KEY,
  description TEXT,
  terms       JSON            -- array of strings
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS subscription_tiers (
  id                   INT AUTO_INCREMENT PRIMARY KEY,
  plan_name            VARCHAR(150) NOT NULL,
  tier_name            VARCHAR(100) NOT NULL,
  annual_fee           DECIMAL(12,2) NOT NULL DEFAULT 0,
  company_size         VARCHAR(100),
  transactions_included INT,
  hukoomi_services     VARCHAR(255),
  training_sessions    INT,
  training_rate        DECIMAL(12,2),
  training_team_members INT,
  legal_advising       INT,
  dedicated_pro        TINYINT(1),
  translation_pages    INT,
  extra_features       JSON,        -- [{label, value}] for plans that don't fit the fixed fields above
  UNIQUE KEY uniq_plan_tier (plan_name, tier_name),
  FOREIGN KEY (plan_name) REFERENCES subscription_plans(name) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_subscriptions (
  id                     VARCHAR(20) PRIMARY KEY,
  customer_id            VARCHAR(20) NOT NULL,
  customer               VARCHAR(200) NOT NULL,
  plan_name              VARCHAR(150) NOT NULL,
  tier_name              VARCHAR(100) NOT NULL,
  annual_fee             DECIMAL(12,2) NOT NULL,
  start_date             DATE NOT NULL,
  expiry_date            DATE NOT NULL,
  status                 ENUM('Active','Cancelled') DEFAULT 'Active',
  training_sessions_used INT DEFAULT 0,
  legal_advising_used    INT DEFAULT 0,
  translation_pages_used INT DEFAULT 0,
  created_at             TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
  -- NOTE: transactions_used is NEVER stored — always computed live as a COUNT of job_cards
  -- for this customer where job_cards.created_at >= start_date and status NOT IN
  -- ('Cancelled','Pending Approval'). See src/routes/subscriptions.routes.js.
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- NOTIFICATIONS
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
  id           VARCHAR(20) PRIMARY KEY,
  type         VARCHAR(50),
  title        VARCHAR(255) NOT NULL,
  body         TEXT,
  audience     JSON NOT NULL,   -- array mixing role keys and specific user IDs
  read_flag    TINYINT(1) DEFAULT 0,   -- superseded by notification_reads below; no longer read or written
  email_sent   TINYINT(1) DEFAULT 0,
  emailed_at   TIMESTAMP NULL,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Per-recipient read state. A notification's audience is often a shared role (e.g. "accounts"),
-- so read status can't live on the notification row itself — one person opening it would mark it
-- read for everyone else in that role too. Presence of a row = read by that user; absence = unread.
CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id  VARCHAR(20) NOT NULL,
  user_id           VARCHAR(20) NOT NULL,
  read_at           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id, user_id),
  FOREIGN KEY (notification_id) REFERENCES notifications(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- DATA MANAGER MODULE
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS data_records (
  id                VARCHAR(20) PRIMARY KEY,
  company_name      VARCHAR(200) NOT NULL,
  contact_name      VARCHAR(150),
  mobile            VARCHAR(50),
  mobile_normalized VARCHAR(50),          -- digits only, for fast duplicate lookup
  email             VARCHAR(190),
  email_normalized  VARCHAR(190),         -- lowercased/trimmed, for fast duplicate lookup
  reference         VARCHAR(255),
  source            VARCHAR(100),
  business_category VARCHAR(150),
  location          VARCHAR(150),
  data_category     ENUM('Own','Company') NOT NULL,
  data_owner        VARCHAR(20) NULL,      -- Own Data only
  assigned_user     VARCHAR(20) NULL,      -- Company Data only, nullable = in the pool
  status            ENUM('New','Contacted','Interested','Not Interested','Converted to Lead','Archived') DEFAULT 'New',
  remarks           TEXT,
  archived_reason   VARCHAR(100),
  created_by        VARCHAR(20),
  lead_id           VARCHAR(20) NULL,
  last_contact_date DATE,
  email_sent_at     TIMESTAMP NULL,
  whatsapp_sent_at  TIMESTAMP NULL,
  call_completed_at TIMESTAMP NULL,
  dataset_name      VARCHAR(150) NULL,      -- named batch from Add Data/Import, e.g. "August Trade Fair List"
  created_date      DATE DEFAULT (CURRENT_DATE),
  INDEX idx_mobile_norm (mobile_normalized),
  INDEX idx_email_norm (email_normalized),
  INDEX idx_company_name (company_name),
  INDEX idx_dataset_name (dataset_name),
  FOREIGN KEY (data_owner) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (assigned_user) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS data_export_history (
  id           VARCHAR(20) PRIMARY KEY,
  exported_by  VARCHAR(150),
  export_date  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  record_count INT,
  purpose      VARCHAR(100),
  format       VARCHAR(20)
) ENGINE=InnoDB;

-- Singleton app-wide settings row (id always = 1)
CREATE TABLE IF NOT EXISTS app_settings (
  id                            INT PRIMARY KEY DEFAULT 1,
  email_notifications_enabled  TINYINT(1) DEFAULT 1
) ENGINE=InnoDB;

-- Editable text for every email the app sends or helps a staff member compose — both the fully
-- automated reminders (cheque_deposit, software_renewal, lead_followup — sent by the cron jobs in
-- src/services/*.js with no human in the loop) and the staff-composed ones (quotation_email,
-- customer_email, invoice_email, subscription_renewal — pre-fill a modal/mailto link a person
-- reviews before sending). subject/body use {{placeholder}} tokens filled in at send time — see
-- renderTemplate in src/utils/helpers.js and each template row's own `placeholders` list.
CREATE TABLE IF NOT EXISTS email_templates (
  template_key VARCHAR(50) PRIMARY KEY,
  label        VARCHAR(150) NOT NULL,
  subject      VARCHAR(255) NOT NULL DEFAULT '',
  body         TEXT NOT NULL,
  placeholders VARCHAR(500),
  updated_by   VARCHAR(20),
  updated_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Singleton settings row (id always = 1)
CREATE TABLE IF NOT EXISTS data_settings (
  id                      INT PRIMARY KEY DEFAULT 1,
  daily_email_target      INT DEFAULT 10,
  daily_whatsapp_target   INT DEFAULT 10,
  daily_call_target       INT DEFAULT 10,
  email_interval_minutes  INT DEFAULT 5,
  whatsapp_interval_minutes INT DEFAULT 10,
  recycling_enabled       TINYINT(1) DEFAULT 1,
  recycling_days          INT DEFAULT 30,
  email_subject           VARCHAR(255) DEFAULT 'Business Introduction',
  email_body              TEXT,
  whatsapp_body           TEXT
) ENGINE=InnoDB;

-- Per-user daily counters for the Data Manager send-limit/cooldown rules.
CREATE TABLE IF NOT EXISTS data_user_activity (
  user_id         VARCHAR(20) NOT NULL,
  activity_date   DATE NOT NULL,
  emails_sent     INT DEFAULT 0,
  whatsapps_sent  INT DEFAULT 0,
  calls_completed INT DEFAULT 0,
  last_email_at   TIMESTAMP NULL,
  last_whatsapp_at TIMESTAMP NULL,
  last_call_at    TIMESTAMP NULL,
  PRIMARY KEY (user_id, activity_date),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- DATA MANAGER: BULK EMAIL CAMPAIGNS (upload a name+email list, send one personalised email at a
-- time, waiting a random interval between each). Server-side sending — unlike the per-record
-- "Send email" above, which only opens the user's own mail app. See services/emailCampaignWorker.js.
-- ---------------------------------------------------------------------------
-- The single saved Subject/Body every new campaign starts from (edited in Data Manager >
-- Templates). One row, id = 1. {{name}} in either field becomes the recipient's name.
CREATE TABLE IF NOT EXISTS bulk_email_template (
  id          INT PRIMARY KEY,
  subject     VARCHAR(300) NOT NULL DEFAULT '',
  body        TEXT,
  updated_by  VARCHAR(20),
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Mailboxes a campaign can send from (Data Manager > Bulk Email > Sender mailboxes). A campaign with
-- no sender uses the server's default SMTP account. password_enc is AES-256-GCM (utils/bulkSenders.js)
-- — the login has to be kept so the worker can send unattended — and is never returned by the API.
-- smtp_host/smtp_port NULL = use the server's SMTP_HOST/SMTP_PORT.
CREATE TABLE IF NOT EXISTS bulk_email_senders (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL DEFAULT '',   -- display name recipients see, e.g. "Address Gateway Sales"
  email         VARCHAR(255) NOT NULL UNIQUE,       -- the mailbox address; also its SMTP login
  smtp_host     VARCHAR(255) NULL,
  smtp_port     INT NULL,
  password_enc  TEXT NOT NULL,
  created_by    VARCHAR(20),
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- subject/body are copied onto the campaign when it's created (so later edits to the saved
-- template never change a campaign already sent). next_send_at is set in SQL (NOW() + random
-- interval) so it never depends on the app server's clock/timezone agreeing with MySQL's.
-- sender_id NULL = the default account. sender_email is a snapshot kept when a mailbox is deleted, so
-- a finished campaign still shows what it was sent from — and so a Paused campaign whose mailbox was
-- removed is never quietly switched to the default account (sender_id NULL + sender_email set).
CREATE TABLE IF NOT EXISTS email_campaigns (
  id                    VARCHAR(20) PRIMARY KEY,
  name                  VARCHAR(200) NOT NULL,
  subject               VARCHAR(300) NOT NULL,
  body                  TEXT NOT NULL,
  min_interval_seconds  INT NOT NULL DEFAULT 60,
  max_interval_seconds  INT NOT NULL DEFAULT 180,
  daily_limit           INT NOT NULL DEFAULT 100,
  status                ENUM('Draft','Running','Paused','Completed') NOT NULL DEFAULT 'Draft',
  next_send_at          DATETIME NULL,
  last_error            VARCHAR(500) NULL,
  created_by            VARCHAR(20),
  created_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  started_at            DATETIME NULL,
  completed_at          DATETIME NULL,
  sender_id             INT NULL,
  sender_email          VARCHAR(255) NULL,
  FOREIGN KEY (sender_id) REFERENCES bulk_email_senders(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS email_campaign_recipients (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  campaign_id  VARCHAR(20) NOT NULL,
  seq          INT NOT NULL,             -- upload order — recipients are sent in this order
  email        VARCHAR(255) NOT NULL,
  name         VARCHAR(200),
  status       ENUM('Pending','Sending','Sent','Failed') NOT NULL DEFAULT 'Pending',
  sent_at      DATETIME NULL,
  error        VARCHAR(255) NULL,
  INDEX idx_campaign_status_seq (campaign_id, status, seq),
  FOREIGN KEY (campaign_id) REFERENCES email_campaigns(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- TENANT MANAGEMENT (office rooms rented out to third parties — kept deliberately
-- separate from the Company Finance module: its own tables, its own simple month-by-month
-- rent ledger, no shared cheque/expense tracking)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenants (
  id             VARCHAR(20) PRIMARY KEY,
  room           VARCHAR(100) NOT NULL,
  tenant_name    VARCHAR(200) NOT NULL,
  contact        VARCHAR(150),
  phone          VARCHAR(50),
  monthly_rent   DECIMAL(12,2) NOT NULL DEFAULT 0,
  start_date     DATE NOT NULL,
  status         ENUM('Active','Vacated') DEFAULT 'Active',
  notes          TEXT,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- One row per rent month for a tenant — rows from start_date through the current month are
-- lazily backfilled (INSERT IGNORE) whenever the tenant is opened, rather than needing a cron
-- job to create "next month" ahead of time. amount_paid/mode/cheque_* stay empty until a payment
-- is recorded against that month; a cheque payment's cheque_deposited flag drives the reminder
-- button (see /tenants/:id/payments/:paymentId/remind-deposit).
CREATE TABLE IF NOT EXISTS tenant_payments (
  id                VARCHAR(20) PRIMARY KEY,
  tenant_id         VARCHAR(20) NOT NULL,
  month             DATE NOT NULL,
  amount_due        DECIMAL(12,2) NOT NULL DEFAULT 0,
  amount_paid       DECIMAL(12,2) NOT NULL DEFAULT 0,
  paid_at           DATE,
  mode              ENUM('Cash','Cheque','Bank Transfer','Online'),
  cheque_number     VARCHAR(50),
  cheque_bank       VARCHAR(150),
  cheque_date       DATE,
  cheque_deposited  TINYINT(1) NOT NULL DEFAULT 0,
  notes             VARCHAR(255),
  UNIQUE KEY uq_tenant_month (tenant_id, month),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- ACTIVITY LOG (shared audit trail shown on the Dashboard)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS activity_log (
  id      INT AUTO_INCREMENT PRIMARY KEY,
  text    VARCHAR(500) NOT NULL,
  at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- SALES INCENTIVES
-- ---------------------------------------------------------------------------

-- Named, reusable slab/tier plans for salespeople whose rate scales with how much they've
-- collected in the month (see incentive_lines.slab_breakdown for how one payment gets split
-- across these bands, progressively, the way income tax bands work). Editing a plan here only
-- ever affects future calculations — user_plan_history below pins which plan (or flat rate) was
-- actually in effect on any given date, so recalculating a past month never uses today's settings.
CREATE TABLE IF NOT EXISTS incentive_plans (
  id          VARCHAR(20) PRIMARY KEY,
  name        VARCHAR(150) NOT NULL,
  -- [{from, to, rate}, ...] amounts in QAR, rate as a fraction (0.35 = 35%); `to` null means
  -- "and above" for the last slab. Validated (no gaps/overlaps) at the API layer, not here.
  slabs       JSON NOT NULL,
  created_by  VARCHAR(20),
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Each salesperson's current incentive setup. Kept separate from user_plan_history below (the
-- point-in-time record actually used for calculation) so "what's configured right now, to show on
-- the settings screen" never has to be reverse-engineered from history.
CREATE TABLE IF NOT EXISTS salesperson_incentive_settings (
  user_id           VARCHAR(20) PRIMARY KEY,
  incentive_type    ENUM('flat','slab') NOT NULL DEFAULT 'flat',
  default_rate      DECIMAL(6,4) NULL,  -- fraction, e.g. 0.3500 — used when incentive_type = 'flat'
  incentive_plan_id VARCHAR(20) NULL,   -- used when incentive_type = 'slab'
  updated_by        VARCHAR(20),
  updated_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (incentive_plan_id) REFERENCES incentive_plans(id) ON DELETE SET NULL,
  FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Point-in-time history of each salesperson's incentive setup — a row is inserted every time
-- salesperson_incentive_settings changes, stamped with when it took effect. Calculating any past
-- month's incentive looks up whichever row was effective on that month's 1st, not today's
-- settings, so changing someone's plan in December never rewrites what they earned in June.
CREATE TABLE IF NOT EXISTS user_plan_history (
  id                VARCHAR(20) PRIMARY KEY,
  user_id           VARCHAR(20) NOT NULL,
  incentive_type    ENUM('flat','slab') NOT NULL,
  rate              DECIMAL(6,4) NULL,
  incentive_plan_id VARCHAR(20) NULL,
  effective_from    DATE NOT NULL,
  created_by        VARCHAR(20),
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (incentive_plan_id) REFERENCES incentive_plans(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_plan_history_user (user_id, effective_from)
) ENGINE=InnoDB;

-- One row per payment that counts toward a salesperson's incentive — an invoice's advance/balance
-- payments each create their own line (see POST /invoices/:id/payments). base_amount is the
-- payment's Professional Fee portion (pf_amount) — Government Fee is pass-through and never
-- incentivized, the same rule the Dashboard's own "Payment collected" KPI already follows.
-- slab_breakdown records exactly how a slab-type calculation was split across bands so the
-- Incentive panel can show the "why", not just the final number. A refund landing on the same
-- quotation later only sets refund_flagged_at here — it does NOT auto-change status (an admin
-- reviews and revokes it manually; see "Refund handling" decision).
CREATE TABLE IF NOT EXISTS incentive_lines (
  id                 VARCHAR(20) PRIMARY KEY,
  quotation_id       VARCHAR(20) NOT NULL,
  payment_id         VARCHAR(30) NOT NULL,
  salesperson_id     VARCHAR(20) NOT NULL,
  base_amount        DECIMAL(12,2) NOT NULL,
  bank_charges       DECIMAL(12,2) NOT NULL DEFAULT 0,
  other_costs        DECIMAL(12,2) NOT NULL DEFAULT 0,
  net_amount         DECIMAL(12,2) NOT NULL,
  rate               DECIMAL(6,4) NOT NULL,   -- blended effective rate, for slab lines
  calculated_amount  DECIMAL(12,2) NOT NULL,
  final_amount       DECIMAL(12,2) NOT NULL,
  override_note      VARCHAR(500) NULL,       -- required when final_amount differs from round(calculated_amount)
  slab_breakdown     JSON NULL,               -- [{from, to, rate, portion, amount}, ...] — slab plans only
  status             ENUM('estimated','verified','paid','rejected','revoked') NOT NULL DEFAULT 'estimated',
  reject_reason      VARCHAR(500) NULL,
  revoke_reason      VARCHAR(500) NULL,
  recoverable_amount DECIMAL(12,2) NULL,      -- set when revoked after already being paid out
  refund_flagged_at  TIMESTAMP NULL,          -- a refund was recorded on this quotation; awaiting admin review
  verified_by        VARCHAR(20) NULL,
  verified_at        TIMESTAMP NULL,
  paid_at            TIMESTAMP NULL,
  created_at         TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_incentive_payment (payment_id),
  FOREIGN KEY (quotation_id) REFERENCES quotations(id) ON DELETE CASCADE,
  FOREIGN KEY (payment_id) REFERENCES invoice_payments(id) ON DELETE CASCADE,
  FOREIGN KEY (salesperson_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_incentive_salesperson (salesperson_id, status),
  INDEX idx_incentive_status (status)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------------
-- RECRUITMENT (simple candidate pipeline — a plain status list, not a Kanban; see
-- src/routes/candidates.routes.js and frontend/src/App.jsx's RecruitmentPage)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS candidates (
  id          VARCHAR(20) PRIMARY KEY,
  name        VARCHAR(150) NOT NULL,
  position    VARCHAR(150),
  mobile      VARCHAR(30),
  email       VARCHAR(190),
  status      ENUM('Interview Scheduled','Shortlisted','Rejected','Hired') NOT NULL DEFAULT 'Interview Scheduled',
  created_by  VARCHAR(20),
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;
