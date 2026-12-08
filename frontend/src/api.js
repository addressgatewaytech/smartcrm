// Thin fetch wrapper for the Address Gateway backend API.
// Same-origin in production (frontend is served by the same Express app); a Vite dev
// proxy (see vite.config.js) forwards /api and /uploads to localhost:3000 in development.

let authToken = localStorage.getItem("agw_token") || null;
// Set only while "viewing as" another user — holds the real admin's own token so returning to
// it doesn't require a fresh login. Its presence is also how the UI knows impersonation is active.
let adminToken = localStorage.getItem("agw_admin_token") || null;

export function setToken(token) {
  authToken = token;
  if (token) localStorage.setItem("agw_token", token);
  else localStorage.removeItem("agw_token");
}
export function getToken() {
  return authToken;
}

export function isImpersonating() {
  return !!adminToken;
}
// Starts (or switches) a "view as" session: stashes the real admin token the first time this is
// called, then makes the impersonated user's token the active one.
export function beginImpersonation(impersonatedToken) {
  if (!adminToken) {
    adminToken = authToken;
    localStorage.setItem("agw_admin_token", adminToken);
  }
  setToken(impersonatedToken);
}
export function endImpersonation() {
  if (!adminToken) return;
  setToken(adminToken);
  adminToken = null;
  localStorage.removeItem("agw_admin_token");
}
// A real logout must discard both tokens — otherwise a stashed admin token from a previous
// impersonation session would leak into whichever account logs in next on this browser.
export function clearAllTokens() {
  setToken(null);
  adminToken = null;
  localStorage.removeItem("agw_admin_token");
}

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, body, isFormData = false, tokenOverride) {
  const headers = {};
  const useToken = tokenOverride || authToken;
  if (useToken) headers["Authorization"] = `Bearer ${useToken}`;
  if (!isFormData && body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    // Belt-and-suspenders alongside the server's Cache-Control: no-store — some browsers
    // (Safari especially) are more aggressive about reusing a cached GET than others, which
    // otherwise shows up as "the list didn't update" after a create/edit elsewhere.
    cache: "no-store",
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });

  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json") ? await res.json().catch(() => ({})) : await res.text();

  if (!res.ok) {
    const message = (data && data.error) || `Request failed (${res.status})`;
    // A 401 while a token was actually sent means that token is no longer valid (expired, or the
    // user was signed out elsewhere) — as opposed to a plain failed login attempt, which sends no
    // token at all. Tell the app at large so it can drop the stale session and say why, instead of
    // just surfacing this one request's own "Invalid or expired token" as if it were that action's
    // own error.
    if (res.status === 401 && useToken) {
      window.dispatchEvent(new CustomEvent("agw:session-expired"));
    }
    throw new ApiError(message, res.status);
  }
  return data;
}

const get = (path) => request("GET", path);
const post = (path, body) => request("POST", path, body ?? {});
const patch = (path, body) => request("PATCH", path, body ?? {});
const del = (path) => request("DELETE", path);
const postForm = (path, formData) => request("POST", path, formData, true);

export const api = {
  auth: {
    login: (email, password) => post("/auth/login", { email, password }),
    logout: () => post("/auth/logout"),
    me: () => get("/auth/me"),
    forgotPassword: (email) => post("/auth/forgot-password", { email }),
    resetPassword: (email, otp, newPassword) => post("/auth/reset-password", { email, otp, newPassword }),
    changePassword: (currentPassword, newPassword) => post("/auth/change-password", { currentPassword, newPassword }),
    // Uses the stashed admin token (if already impersonating someone) rather than whichever
    // token is currently active, so switching directly from one "view as" user to another works
    // without needing to return to the admin account first.
    impersonate: (userId) => request("POST", `/auth/impersonate/${userId}`, {}, false, adminToken || authToken),
  },
  users: {
    list: () => get("/users"),
    create: (payload) => post("/users", payload),
    update: (id, payload) => patch(`/users/${id}`, payload),
    toggleActive: (id) => post(`/users/${id}/toggle-active`),
    resetPassword: (id, password) => post(`/users/${id}/reset-password`, { password }),
    remove: (id) => del(`/users/${id}`),
    uploadPhoto: (id, file) => { const fd = new FormData(); fd.append("photo", file); return postForm(`/users/${id}/photo`, fd); },
    addDoc: (id, doc) => post(`/users/${id}/docs`, doc),
    updateDoc: (id, docId, payload) => patch(`/users/${id}/docs/${docId}`, payload),
    removeDoc: (id, docId) => del(`/users/${id}/docs/${docId}`),
    setCloudLink: (id, url) => patch(`/users/${id}/cloud-link`, { url }),
    myPermissions: () => get("/users/me/permissions"),
    permissions: (id) => get(`/users/${id}/permissions`),
    setPermissions: (id, grid) => request("PUT", `/users/${id}/permissions`, { permissions: grid }),
  },
  leads: {
    list: () => get("/leads"),
    create: (payload) => post("/leads", payload),
    update: (id, payload) => patch(`/leads/${id}`, payload),
    followUp: (id, payload) => post(`/leads/${id}/follow-up`, payload),
    convertToDeal: (id) => post(`/leads/${id}/convert-to-deal`, {}),
    assign: (id, userId) => post(`/leads/${id}/assign`, { userId }),
    remove: (id) => del(`/leads/${id}`),
  },
  deals: {
    list: () => get("/deals"),
    create: (payload) => post("/deals", payload),
    update: (id, payload) => patch(`/deals/${id}`, payload),
    remove: (id) => del(`/deals/${id}`),
  },
  quotations: {
    list: () => get("/quotations"),
    get: (id) => get(`/quotations/${id}`),
    create: (payload) => post("/quotations", payload),
    update: (id, payload) => patch(`/quotations/${id}`, payload),
    remove: (id) => del(`/quotations/${id}`),
    approveDiscount: (id) => post(`/quotations/${id}/approve-discount`),
    submitForApproval: (id) => post(`/quotations/${id}/submit-for-approval`),
    setStatus: (id, status) => post(`/quotations/${id}/status`, { status }),
    toggleFavorite: (id) => post(`/quotations/${id}/favorite`),
    setOwner: (id, owner) => post(`/quotations/${id}/owner`, { owner }),
    markEmailed: (id, cc) => post(`/quotations/${id}/emailed`, { cc }),
    clone: (id, customer) => post(`/quotations/${id}/clone`, { customer }),
    revise: (id) => post(`/quotations/${id}/revise`),
    convertToSalesOrder: (id) => post(`/quotations/${id}/convert-to-sales-order`),
    pdfUrl: (id) => `/api/quotations/${id}/pdf`,
    // The PDF endpoint requires the same Bearer auth as everything else, so a plain <a href>/
    // window.open() can't be used (browsers don't attach custom headers to navigation) — fetch
    // it as a blob instead and hand the caller something it can turn into a download.
    downloadPdf: async (id) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/quotations/${id}/pdf`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
  },
  salesOrders: {
    list: () => get("/sales-orders"),
    onboard: (id) => post(`/sales-orders/${id}/onboard`),
    update: (id, payload) => patch(`/sales-orders/${id}`, payload),
    remove: (id) => del(`/sales-orders/${id}`),
    // Same reasoning as quotations.downloadPdf: needs the Bearer auth header a plain <a href>
    // can't send, so fetch as a blob and let the caller turn it into a download.
    downloadPdf: async (id) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/sales-orders/${id}/pdf`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
  },
  invoices: {
    list: () => get("/invoices"),
    // payload: { amount, mode, paidAt, pfAmount?, gfAmount?, nextPaymentAmount?, nextPaymentDate? }
    // — pfAmount/gfAmount only matter (and are only ever sent) for a Mixed Professional+Government
    // Fee invoice; the backend fills both in itself for a pure invoice of either kind.
    recordPayment: (id, payload) => post(`/invoices/${id}/payments`, payload),
    editPayment: (id, paymentId, payload) => patch(`/invoices/${id}/payments/${paymentId}`, payload),
    removePayment: (id, paymentId) => del(`/invoices/${id}/payments/${paymentId}`),
    setNextPayment: (id, payload) => patch(`/invoices/${id}/next-payment`, payload),
    markEmailed: (id, cc) => post(`/invoices/${id}/emailed`, { cc }),
    update: (id, payload) => patch(`/invoices/${id}`, payload),
    remove: (id) => del(`/invoices/${id}`),
    downloadPdf: async (id) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/invoices/${id}/pdf`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
  },
  customers: {
    list: () => get("/customers"),
    create: (payload) => post("/customers", payload),
    update: (id, payload) => patch(`/customers/${id}`, payload),
    remove: (id) => del(`/customers/${id}`),
    setCloudLink: (id, url) => patch(`/customers/${id}/cloud-link`, { url }),
    setAuditStatus: (id, year, payload) => patch(`/customers/${id}/audit/${year}`, payload),
    merge: (targetId, sourceId) => post(`/customers/${targetId}/merge`, { sourceId }),
    addDoc: (id, doc) => post(`/customers/${id}/docs`, doc),
    updateDoc: (id, docId, payload) => patch(`/customers/${id}/docs/${docId}`, payload),
    removeDoc: (id, docId) => del(`/customers/${id}/docs/${docId}`),
    addEmployee: (id, employee) => post(`/customers/${id}/employees`, employee),
    updateEmployee: (id, empId, payload) => patch(`/customers/${id}/employees/${empId}`, payload),
    removeEmployee: (id, empId) => del(`/customers/${id}/employees/${empId}`),
    addEmployeeDoc: (id, empId, doc) => post(`/customers/${id}/employees/${empId}/docs`, doc),
    updateEmployeeDoc: (id, empId, docId, payload) => patch(`/customers/${id}/employees/${empId}/docs/${docId}`, payload),
    removeEmployeeDoc: (id, empId, docId) => del(`/customers/${id}/employees/${empId}/docs/${docId}`),
    dashboard: (id) => get(`/customers/${id}/dashboard`),
    listOnboarding: (id) => get(`/customers/${id}/onboarding`),
    createOnboarding: (id, formType) => post(`/customers/${id}/onboarding`, { formType }),
    saveOnboarding: (id, formId, payload) => patch(`/customers/${id}/onboarding/${formId}`, payload),
    generateOnboardingLink: (id, formId) => post(`/customers/${id}/onboarding/${formId}/link`),
    // Same reasoning as quotations.downloadPdf: needs the Bearer auth header a plain <a href>
    // can't send, so fetch as a blob and let the caller turn it into a download.
    downloadOnboardingPdf: async (id, formId) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/customers/${id}/onboarding/${formId}/pdf`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
    // A blank, customer-independent template — for printing before a prospect is even a customer
    // record yet, straight from the Customer & KYC list.
    downloadOnboardingTemplate: async (formType) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/customers/onboarding-template/pdf?formType=${encodeURIComponent(formType)}`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
    downloadStatementPdf: async (id) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/customers/${id}/statement/pdf`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
  },
  jobCards: {
    list: () => get("/job-cards"),
    createDirect: (payload) => post("/job-cards/direct", payload),
    approve: (id) => post(`/job-cards/${id}/approve`),
    reject: (id, reason) => post(`/job-cards/${id}/reject`, { reason }),
    assign: (id, assignees) => post(`/job-cards/${id}/assign`, { assignees }),
    setStatus: (id, status, reason) => post(`/job-cards/${id}/status`, { status, reason }),
    update: (id, payload) => patch(`/job-cards/${id}`, payload),
    changeCustomer: (id, customerId) => patch(`/job-cards/${id}/customer`, { customerId }),
    toggleChecklistItem: (id, itemId) => post(`/job-cards/${id}/checklist`, { itemId }),
    removeChecklistItem: (id, itemId) => post(`/job-cards/${id}/checklist`, { itemId, remove: true }),
    addChecklistItem: (id, label) => post(`/job-cards/${id}/checklist`, { label }),
    addComment: (id, note) => post(`/job-cards/${id}/comment`, { note }),
    remove: (id) => del(`/job-cards/${id}`),
    downloadPdf: async (id) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/job-cards/${id}/pdf`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
  },
  tasks: {
    list: () => get("/tasks"),
    create: (payload) => post("/tasks", payload),
    update: (id, payload) => patch(`/tasks/${id}`, payload),
    accept: (id) => post(`/tasks/${id}/accept`),
    progress: (id, progressPct, note) => post(`/tasks/${id}/progress`, { progressPct, note }),
    submitForApproval: (id) => post(`/tasks/${id}/submit-for-approval`),
    approve: (id) => post(`/tasks/${id}/approve`),
    reject: (id, reason) => post(`/tasks/${id}/reject`, { reason }),
    remove: (id) => del(`/tasks/${id}`),
    setContentStageTarget: (id, idx, targetDate) => patch(`/tasks/${id}/content-stages/${idx}/target`, { targetDate }),
    advanceContentStage: (id) => post(`/tasks/${id}/content-stages/advance`),
    adminOverrideContentStage: (id, idx, completedAt) => post(`/tasks/${id}/content-stages/${idx}/override`, { completedAt }),
    addComment: (id, note) => post(`/tasks/${id}/comment`, { note }),
    // Same reasoning as quotations.downloadPdf: needs the Bearer auth header a plain <a href>
    // can't send, so fetch as a blob and let the caller turn it into a download.
    downloadPdf: async (id) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/tasks/${id}/pdf`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
  },
  todos: {
    list: () => get("/todos"),
    create: (payload) => post("/todos", payload),
    update: (id, payload) => patch(`/todos/${id}`, payload),
    remove: (id) => del(`/todos/${id}`),
  },
  taskTemplates: {
    list: () => get("/task-templates"),
    create: (payload) => post("/task-templates", payload),
    update: (id, payload) => patch(`/task-templates/${id}`, payload),
    remove: (id) => del(`/task-templates/${id}`),
  },
  salesTasks: {
    definitions: () => get("/sales-tasks/definitions"),
    updateTarget: (id, target) => patch(`/sales-tasks/definitions/${id}`, { target }),
    removeDefinition: (id) => del(`/sales-tasks/definitions/${id}`),
    logs: () => get("/sales-tasks/logs"),
    increment: (taskDefId, delta) => post(`/sales-tasks/logs/${taskDefId}/increment`, { delta }),
    setCount: (taskDefId, count) => patch(`/sales-tasks/logs/${taskDefId}`, { count }),
  },
  subscriptions: {
    plans: () => get("/subscriptions/plans"),
    addPlan: (name, description) => post("/subscriptions/plans", { name, description }),
    updatePlanMeta: (name, payload) => patch(`/subscriptions/plans/${encodeURIComponent(name)}`, payload),
    removePlan: (name) => del(`/subscriptions/plans/${encodeURIComponent(name)}`),
    updateTier: (plan, tierName, payload) => request("PUT", `/subscriptions/plans/${encodeURIComponent(plan)}/tiers/${encodeURIComponent(tierName)}`, payload),
    addTier: (plan, tierName) => post(`/subscriptions/plans/${encodeURIComponent(plan)}/tiers`, { tierName }),
    removeTier: (plan, tierName) => del(`/subscriptions/plans/${encodeURIComponent(plan)}/tiers/${encodeURIComponent(tierName)}`),
    list: () => get("/subscriptions"),
    create: (payload) => post("/subscriptions", payload),
    update: (id, payload) => patch(`/subscriptions/${id}`, payload),
    remove: (id) => del(`/subscriptions/${id}`),
    renew: (id, startDate, alsoInvoice) => post(`/subscriptions/${id}/renew`, { startDate, alsoInvoice }),
    cancel: (id) => post(`/subscriptions/${id}/cancel`),
    logUsage: (id, field, amount) => post(`/subscriptions/${id}/log-usage`, { field, amount }),
  },
  companyFinance: {
    cheques: () => get("/company-finance/cheques"),
    addCheque: (payload) => post("/company-finance/cheques", payload),
    updateCheque: (id, payload) => patch(`/company-finance/cheques/${id}`, payload),
    removeCheque: (id) => del(`/company-finance/cheques/${id}`),
    softwareSubscriptions: () => get("/company-finance/software-subscriptions"),
    addSoftwareSubscription: (payload) => post("/company-finance/software-subscriptions", payload),
    updateSoftwareSubscription: (id, payload) => patch(`/company-finance/software-subscriptions/${id}`, payload),
    removeSoftwareSubscription: (id) => del(`/company-finance/software-subscriptions/${id}`),
  },
  tenants: {
    list: () => get("/tenants"),
    create: (payload) => post("/tenants", payload),
    update: (id, payload) => patch(`/tenants/${id}`, payload),
    remove: (id) => del(`/tenants/${id}`),
    recordPayment: (id, paymentId, payload) => patch(`/tenants/${id}/payments/${paymentId}`, payload),
    addPaymentMonth: (id, payload) => post(`/tenants/${id}/payments`, payload),
    removePaymentMonth: (id, paymentId) => del(`/tenants/${id}/payments/${paymentId}`),
    markDeposited: (id, paymentId) => post(`/tenants/${id}/payments/${paymentId}/deposited`),
    remindDeposit: (id, paymentId) => post(`/tenants/${id}/payments/${paymentId}/remind-deposit`),
    // Same reasoning as quotations.downloadPdf: needs the Bearer auth header a plain <a href>
    // can't send, so fetch as a blob and let the caller turn it into a download.
    downloadStatementPdf: async (id) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/tenants/${id}/statement/pdf`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
  },
  candidates: {
    list: () => get("/candidates"),
    create: (payload) => post("/candidates", payload),
    update: (id, payload) => patch(`/candidates/${id}`, payload),
    remove: (id) => del(`/candidates/${id}`),
  },
  hr: {
    markAttendance: (userId, date, status) => post("/hr/attendance/mark", { userId, date, status }),
    attendanceFor: (userId, from, to) => get(`/hr/attendance/${userId}?from=${from || ""}&to=${to || ""}`),
    signIn: () => post("/hr/attendance/sign-in"),
    signOut: () => post("/hr/attendance/sign-out"),
    attendanceToday: () => get("/hr/attendance/me/today"),
    attendanceSummary: (from, to, userId) => get(`/hr/attendance/summary?from=${from || ""}&to=${to || ""}${userId ? `&userId=${userId}` : ""}`),
    leaveRequests: () => get("/hr/leave-requests"),
    requestLeave: (payload) => post("/hr/leave-requests", payload),
    decideLeave: (id, status) => post(`/hr/leave-requests/${id}/decide`, { status }),
    removeLeave: (id) => del(`/hr/leave-requests/${id}`),
    punchRequests: () => get("/hr/punch-requests"),
    requestPunch: (payload) => post("/hr/punch-requests", payload),
    decidePunch: (id, status) => post(`/hr/punch-requests/${id}/decide`, { status }),
    removePunch: (id) => del(`/hr/punch-requests/${id}`),
    // Admin-only — see src/routes/hr.routes.js (deliberately not isHrAdmin).
    salaries: (status) => get(`/hr/salary${status ? `?status=${status}` : ""}`),
    updateSalary: (userId, payload) => patch(`/hr/salary/${userId}`, payload),
    payroll: (month) => get(`/hr/payroll?month=${month}`),
    // Same fetch-blob pattern as quotations.downloadPdf, since a plain <a href> can't send Bearer auth.
    payrollExcel: async (month) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/hr/payroll/excel?month=${month}`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate the payroll report", res.status);
      return res.blob();
    },
    myOnboarding: () => get("/hr/onboarding/me"),
    saveMyOnboarding: (payload) => patch("/hr/onboarding/me", payload),
    submitMyOnboarding: () => post("/hr/onboarding/me/submit"),
    onboardingList: () => get("/hr/onboarding"),
    onboardingFor: (userId) => get(`/hr/onboarding/${userId}`),
    saveOnboardingFor: (userId, payload) => patch(`/hr/onboarding/${userId}`, payload),
    decideOnboarding: (userId, status, rejectionReason) => post(`/hr/onboarding/${userId}/decide`, { status, rejectionReason }),
    generateOnboardingInvite: (userId) => post(`/hr/onboarding/${userId}/invite`),
    emailOnboardingInvite: (userId) => post(`/hr/onboarding/${userId}/invite/email`),
    // Same fetch-blob pattern as quotations.downloadPdf, since a plain <a href> can't send Bearer auth.
    onboardingPdf: async (userId) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/hr/onboarding/${userId}/pdf`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate the PDF", res.status);
      return res.blob();
    },
  },
  incentives: {
    mine: () => get("/incentives/mine"),
    byQuotation: (quotationId) => get(`/incentives/by-quotation/${quotationId}`),
    lines: () => get("/incentives/lines"),
    verifyLine: (id, payload) => patch(`/incentives/lines/${id}/verify`, payload),
    rejectLine: (id, reason) => patch(`/incentives/lines/${id}/reject`, { reason }),
    payLine: (id) => patch(`/incentives/lines/${id}/pay`, {}),
    revokeLine: (id, reason) => patch(`/incentives/lines/${id}/revoke`, { reason }),
    clearRefundFlag: (id) => patch(`/incentives/lines/${id}/clear-refund-flag`, {}),
    settings: () => get("/incentives/settings"),
    updateSettings: (userId, payload) => patch(`/incentives/settings/${userId}`, payload),
    plans: () => get("/incentives/plans"),
    addPlan: (payload) => post("/incentives/plans", payload),
    updatePlan: (id, payload) => patch(`/incentives/plans/${id}`, payload),
    removePlan: (id) => del(`/incentives/plans/${id}`),
    testCalc: (payload) => post("/incentives/test-calc", payload),
    // Same fetch-blob pattern as quotations.downloadPdf, since a plain <a href> can't send Bearer auth.
    myReportPdf: async () => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch("/api/incentives/mine/pdf", { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
    salespersonReportPdf: async (userId) => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/incentives/salesperson/${userId}/pdf`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
  },
  notifications: {
    list: () => get("/notifications"),
    create: (payload) => post("/notifications", payload),
    markRead: (id) => post(`/notifications/${id}/read`),
    markAllRead: () => post("/notifications/mark-all-read"),
    email: (id, to, subject, body) => post(`/notifications/${id}/email`, { to, subject, body }),
  },
  reports: {
    businessVolume: (from, to) => get(`/reports/business-volume?from=${from || ""}&to=${to || ""}`),
    salesByPerson: (from, to) => get(`/reports/sales-by-person?from=${from || ""}&to=${to || ""}`),
    collections: (from, to) => get(`/reports/collections?from=${from || ""}&to=${to || ""}`),
    customers: (from, to) => get(`/reports/customers?from=${from || ""}&to=${to || ""}`),
    userBase: () => get("/reports/user-base"),
    attendanceHr: (from, to) => get(`/reports/attendance-hr?from=${from || ""}&to=${to || ""}`),
    operations: (from, to) => get(`/reports/operations?from=${from || ""}&to=${to || ""}`),
    // Generic "render this already-computed report table as a PDF" call — same auth-header-via-
    // fetch-blob pattern as quotations.downloadPdf, since a plain <a href> can't send Bearer auth.
    downloadPdf: async (title, subtitle, columns, rows) => {
      const headers = { "Content-Type": "application/json" };
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/reports/pdf`, { method: "POST", headers, cache: "no-store", body: JSON.stringify({ title, subtitle, columns, rows }) });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
    // Multi-section Sales Report (KPI band + By salesperson table + notes + invoice detail) —
    // same trust-the-client-payload pattern as downloadPdf above, see reports.routes.js.
    downloadSalesReportPdf: async (payload) => {
      const headers = { "Content-Type": "application/json" };
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/reports/sales-report-pdf`, { method: "POST", headers, cache: "no-store", body: JSON.stringify(payload) });
      if (!res.ok) throw new ApiError("Failed to generate PDF", res.status);
      return res.blob();
    },
  },
  dataManager: {
    list: () => get("/data-manager"),
    create: (payload) => post("/data-manager", payload),
    import: (file, dataCategory, datasetName, assignTo) => { const fd = new FormData(); fd.append("file", file); fd.append("dataCategory", dataCategory); if (datasetName) fd.append("datasetName", datasetName); if (assignTo) fd.append("assignTo", assignTo); return postForm("/data-manager/import", fd); },
    assign: (id, userId) => post(`/data-manager/${id}/assign`, { userId }),
    sendEmail: (id, subject, body) => post(`/data-manager/${id}/send-email`, { subject, body }),
    sendWhatsapp: (id) => post(`/data-manager/${id}/send-whatsapp`),
    completeCall: (id) => post(`/data-manager/${id}/complete-call`),
    archive: (id, reason) => post(`/data-manager/${id}/archive`, { reason }),
    convertToLead: (id) => post(`/data-manager/${id}/convert-to-lead`),
    activity: () => get("/data-manager/activity"),
    settings: () => get("/data-manager/settings"),
    updateSettings: (payload) => patch("/data-manager/settings", payload),
    exportData: (scope, format) => get(`/data-manager/export?scope=${encodeURIComponent(scope)}&format=${format}`),
    exportHistory: () => get("/data-manager/export-history"),
    // Bulk email campaigns (routes/emailCampaigns.routes.js) — server-side sending at random intervals.
    campaigns: () => get("/data-manager/email-campaigns"),
    campaign: (id) => get(`/data-manager/email-campaigns/${id}`),
    campaignRecipients: (id) => get(`/data-manager/email-campaigns/${id}/recipients`),
    createCampaign: (formData) => postForm("/data-manager/email-campaigns", formData),
    updateCampaign: (id, payload) => patch(`/data-manager/email-campaigns/${id}`, payload),
    startCampaign: (id) => post(`/data-manager/email-campaigns/${id}/start`),
    pauseCampaign: (id) => post(`/data-manager/email-campaigns/${id}/pause`),
    retryFailedCampaign: (id) => post(`/data-manager/email-campaigns/${id}/retry-failed`),
    removeCampaign: (id) => del(`/data-manager/email-campaigns/${id}`),
    bulkEmailTemplate: () => get("/data-manager/email-campaigns/template"),
    saveBulkEmailTemplate: (subject, body) => request("PUT", "/data-manager/email-campaigns/template", { subject, body }),
    sendTestEmail: (subject, body, senderId) => post("/data-manager/email-campaigns/test-email", { subject, body, senderId }),
    // Mailboxes a campaign can send from ("" / omitted = the server's default account).
    campaignSenders: () => get("/data-manager/email-campaigns/senders"),
    createCampaignSender: (payload) => post("/data-manager/email-campaigns/senders", payload),
    updateCampaignSender: (id, payload) => request("PUT", `/data-manager/email-campaigns/senders/${id}`, payload),
    removeCampaignSender: (id) => del(`/data-manager/email-campaigns/senders/${id}`),
  },
  services: {
    list: () => get("/services"),
    add: (name) => post("/services", { name }),
    remove: (name) => del(`/services/${encodeURIComponent(name)}`),
  },
  itemCatalog: {
    list: () => get("/item-catalog"),
    create: (payload) => post("/item-catalog", payload),
    update: (id, payload) => patch(`/item-catalog/${id}`, payload),
    remove: (id) => del(`/item-catalog/${id}`),
  },
  activities: {
    list: () => get("/activities"),
  },
  serviceCosts: {
    list: () => get("/service-costs"),
    update: (service, cost) => request("PUT", `/service-costs/${encodeURIComponent(service)}`, { cost }),
  },
  quotationTemplates: {
    list: () => get("/quotation-templates"),
    update: (service, payload) => request("PUT", `/quotation-templates/${encodeURIComponent(service)}`, payload),
    remove: (service) => del(`/quotation-templates/${encodeURIComponent(service)}`),
  },
  checklistTemplates: {
    list: () => get("/checklist-templates"),
    update: (service, steps) => request("PUT", `/checklist-templates/${encodeURIComponent(service)}`, { steps }),
  },
  settings: {
    get: () => get("/settings"),
    update: (payload) => patch("/settings", payload),
    emailTemplates: () => get("/settings/email-templates"),
    updateEmailTemplate: (key, payload) => patch(`/settings/email-templates/${encodeURIComponent(key)}`, payload),
    // Same reasoning as quotations.downloadPdf: needs the Bearer auth header a plain <a href>
    // can't send, so fetch as a blob and let the caller turn it into a download.
    downloadBackup: async () => {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const res = await fetch(`/api/settings/backup`, { headers, cache: "no-store" });
      if (!res.ok) throw new ApiError("Failed to generate backup", res.status);
      return res.blob();
    },
  },
  approvalWorkflow: {
    types: () => get("/approval-workflow/types"),
    setTypeApprovers: (key, approverDesignations) => request("PUT", `/approval-workflow/types/${encodeURIComponent(key)}`, { approverDesignations }),
  },
};

export { ApiError };
