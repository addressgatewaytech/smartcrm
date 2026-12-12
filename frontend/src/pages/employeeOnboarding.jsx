// Employee Details Form — digitizes the company's paper "AGBS Employee Details Form". Lives as a
// tab inside EmployeeDetailPage (App.jsx) and as a thin top-level list page for admins/HR reached
// via the "Employee Onboarding" nav item. Snake_case end-to-end (request body + response fields),
// matching the existing /salary and /payroll precedent — self-contained, locally fetched, not part
// of the global store.jsx/mappers.js camelCase layer (see the approved plan for why).
import { useEffect, useState } from "react";
import { Plus, Trash2, Save, Send, Check, X, Download, Camera, FileText, Link2, Copy, Mail, Pencil } from "lucide-react";
import { api, ApiError } from "../api";
import { Stamp, Empty } from "../ui.jsx";
// Pulled in just for the public page below — safe despite App.jsx importing this file in turn (a
// circular import), since CSS is only ever read inside a component body, by which point every
// module has finished loading. Same trick onboardingForm.jsx's PublicOnboardingPage already uses.
import { CSS } from "../App.jsx";

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const BLANK = {
  first_name: "", middle_name: "", last_name: "", father_name: "", mother_name: "", religion: "",
  gender: "", marital_status: "", pregnant: "", spouse_name: "", spouse_dob: "", mother_maiden_name: "",
  passport_number: "", passport_issue_date: "", passport_issue_place: "", passport_expiry_date: "",
  visa_status: "", visa_sponsorship: "", noc_available: "", resident_visa_no: "", resident_visa_expiry: "",
  qatar_address: "", qatar_po_box: "", qatar_telephone: "",
  home_address: "", home_city: "", home_zip: "", home_po_box: "", home_country: "", home_tele_mobile: "",
  dependents: [], education: [], languages: [], computer_skills: [], training: [], emergency_contacts: [], references_json: [],
  criminal_charges: "", criminal_charges_detail: "", relocation_objection: "", relocation_reason: "",
  reference_check_consent: "", relatives_at_company: "", relatives_detail: "",
  status: "Draft", submitted_at: null, decided_at: null, rejection_reason: null,
};

function normalizeForm(data) {
  return { ...BLANK, ...data,
    dependents: data.dependents || [], education: data.education || [], languages: data.languages || [],
    computer_skills: data.computer_skills || [], training: data.training || [],
    emergency_contacts: data.emergency_contacts || [], references_json: data.references_json || [] };
}

function toPayload(form) {
  const { status, submitted_at, decided_at, rejection_reason, user_id, updated_at, ...rest } = form;
  return rest;
}

function Field({ label, children }) {
  return <div className="field"><label>{label}</label>{children}</div>;
}

function TextField({ label, value, onChange, readOnly, type = "text" }) {
  return <Field label={label}><input disabled={readOnly} type={type} value={value || ""} onChange={(e) => onChange(e.target.value)} /></Field>;
}

function SelectField({ label, value, onChange, readOnly, options }) {
  return (
    <Field label={label}>
      <select disabled={readOnly} value={value || ""} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </Field>
  );
}

function RepeatingSection({ title, rows, setRows, blank, fields, readOnly }) {
  const setRow = (i, patch) => setRows(rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addRow = () => setRows([...rows, { ...blank }]);
  const removeRow = (i) => setRows(rows.filter((_, idx) => idx !== i));

  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
        <strong style={{ fontSize: 13 }}>{title}</strong>
        {!readOnly && <button type="button" className="btn btn-sm btn-ghost" onClick={addRow}><Plus size={13} /> Add</button>}
      </div>
      {rows.length === 0 && <p className="modal-sub" style={{ marginTop: 0 }}>None added.</p>}
      {rows.map((row, i) => (
        <div key={i} className="agw-card" style={{ marginTop: 8, position: "relative" }}>
          {!readOnly && (
            <button type="button" className="btn btn-sm btn-ghost" style={{ position: "absolute", top: 8, right: 8, color: "var(--danger)" }} onClick={() => removeRow(i)}>
              <Trash2 size={13} />
            </button>
          )}
          <div className="row3">
            {fields.map((f) => (
              f.type === "select" ? (
                <SelectField key={f.key} label={f.label} readOnly={readOnly} options={f.options} value={row[f.key]} onChange={(v) => setRow(i, { [f.key]: v })} />
              ) : (
                <TextField key={f.key} label={f.label} readOnly={readOnly} type={f.type} value={row[f.key]} onChange={(v) => setRow(i, { [f.key]: v })} />
              )
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const YES_NO = ["Yes", "No"];

export function EmployeeOnboardingFormFields({ form, setForm, readOnly }) {
  const set = (key) => (v) => setForm((f) => ({ ...f, [key]: v }));
  const setRows = (key) => (rows) => setForm((f) => ({ ...f, [key]: rows }));

  return (
    <div>
      <div style={{ marginBottom: 18 }}>
        <strong style={{ fontSize: 13 }}>Personal Details</strong>
        <div className="row3" style={{ marginTop: 6 }}>
          <TextField label="First Name" readOnly={readOnly} value={form.first_name} onChange={set("first_name")} />
          <TextField label="Middle Name" readOnly={readOnly} value={form.middle_name} onChange={set("middle_name")} />
          <TextField label="Last Name" readOnly={readOnly} value={form.last_name} onChange={set("last_name")} />
        </div>
        <div className="row3">
          <TextField label="Father's Name" readOnly={readOnly} value={form.father_name} onChange={set("father_name")} />
          <TextField label="Mother's Name" readOnly={readOnly} value={form.mother_name} onChange={set("mother_name")} />
          <TextField label="Mother's Maiden Name" readOnly={readOnly} value={form.mother_maiden_name} onChange={set("mother_maiden_name")} />
        </div>
        <div className="row3">
          <TextField label="Religion" readOnly={readOnly} value={form.religion} onChange={set("religion")} />
          <SelectField label="Gender" readOnly={readOnly} options={["Male", "Female"]} value={form.gender} onChange={set("gender")} />
          <SelectField label="Marital Status" readOnly={readOnly} options={["Single", "Married"]} value={form.marital_status} onChange={set("marital_status")} />
        </div>
        <div className="row3">
          <SelectField label="Pregnant" readOnly={readOnly} options={YES_NO} value={form.pregnant} onChange={set("pregnant")} />
          <TextField label="Spouse Name" readOnly={readOnly} value={form.spouse_name} onChange={set("spouse_name")} />
          <TextField label="Spouse DOB" readOnly={readOnly} type="date" value={form.spouse_dob} onChange={set("spouse_dob")} />
        </div>
      </div>

      <div style={{ marginBottom: 18 }}>
        <strong style={{ fontSize: 13 }}>Passport &amp; Visa</strong>
        <div className="row3" style={{ marginTop: 6 }}>
          <TextField label="Passport Number" readOnly={readOnly} value={form.passport_number} onChange={set("passport_number")} />
          <TextField label="Issue Date" readOnly={readOnly} type="date" value={form.passport_issue_date} onChange={set("passport_issue_date")} />
          <TextField label="Issue Place" readOnly={readOnly} value={form.passport_issue_place} onChange={set("passport_issue_place")} />
        </div>
        <div className="row3">
          <TextField label="Expiry Date" readOnly={readOnly} type="date" value={form.passport_expiry_date} onChange={set("passport_expiry_date")} />
          <SelectField label="Visa Status" readOnly={readOnly} options={["Visit/Tourist", "Resident"]} value={form.visa_status} onChange={set("visa_status")} />
          <TextField label="Visa Sponsorship" readOnly={readOnly} value={form.visa_sponsorship} onChange={set("visa_sponsorship")} />
        </div>
        <div className="row3">
          <SelectField label="NOC Available" readOnly={readOnly} options={YES_NO} value={form.noc_available} onChange={set("noc_available")} />
          <TextField label="Resident Visa No." readOnly={readOnly} value={form.resident_visa_no} onChange={set("resident_visa_no")} />
          <TextField label="Resident Visa Expiry" readOnly={readOnly} type="date" value={form.resident_visa_expiry} onChange={set("resident_visa_expiry")} />
        </div>
      </div>

      <div style={{ marginBottom: 18 }}>
        <strong style={{ fontSize: 13 }}>Addresses</strong>
        <div className="row3" style={{ marginTop: 6 }}>
          <TextField label="Qatar Address" readOnly={readOnly} value={form.qatar_address} onChange={set("qatar_address")} />
          <TextField label="Qatar P.O. Box" readOnly={readOnly} value={form.qatar_po_box} onChange={set("qatar_po_box")} />
          <TextField label="Qatar Telephone" readOnly={readOnly} value={form.qatar_telephone} onChange={set("qatar_telephone")} />
        </div>
        <div className="row3">
          <TextField label="Home Address" readOnly={readOnly} value={form.home_address} onChange={set("home_address")} />
          <TextField label="Home City" readOnly={readOnly} value={form.home_city} onChange={set("home_city")} />
          <TextField label="Home Zip" readOnly={readOnly} value={form.home_zip} onChange={set("home_zip")} />
        </div>
        <div className="row3">
          <TextField label="Home P.O. Box" readOnly={readOnly} value={form.home_po_box} onChange={set("home_po_box")} />
          <TextField label="Home Country" readOnly={readOnly} value={form.home_country} onChange={set("home_country")} />
          <TextField label="Home Tele/Mobile" readOnly={readOnly} value={form.home_tele_mobile} onChange={set("home_tele_mobile")} />
        </div>
      </div>

      <RepeatingSection title="Dependents" readOnly={readOnly} rows={form.dependents} setRows={setRows("dependents")}
        blank={{ name: "", relationship: "", dob: "", occupation: "" }}
        fields={[{ key: "name", label: "Name" }, { key: "relationship", label: "Relationship" }, { key: "dob", label: "DOB", type: "date" }, { key: "occupation", label: "Occupation" }]} />

      <RepeatingSection title="Education" readOnly={readOnly} rows={form.education} setRows={setRows("education")}
        blank={{ school: "", placeCountry: "", fromYear: "", toYear: "", certificate: "", specialization: "" }}
        fields={[{ key: "school", label: "School / University" }, { key: "placeCountry", label: "Place & Country" }, { key: "fromYear", label: "From Year" }, { key: "toYear", label: "To Year" }, { key: "certificate", label: "Certificate" }, { key: "specialization", label: "Specialization" }]} />

      <RepeatingSection title="Languages" readOnly={readOnly} rows={form.languages} setRows={setRows("languages")}
        blank={{ language: "", understand: "", write: "", speak: "" }}
        fields={[{ key: "language", label: "Language" }, { key: "understand", label: "Understand", type: "select", options: ["Fair", "Good", "Excellent"] }, { key: "write", label: "Write", type: "select", options: ["Fair", "Good", "Excellent"] }, { key: "speak", label: "Speak", type: "select", options: ["Fair", "Good", "Excellent"] }]} />

      <RepeatingSection title="Computer Skills" readOnly={readOnly} rows={form.computer_skills} setRows={setRows("computer_skills")}
        blank={{ program: "", level: "" }}
        fields={[{ key: "program", label: "Program" }, { key: "level", label: "Level", type: "select", options: ["Fair", "Proficient", "Highly Proficient"] }]} />

      <RepeatingSection title="Training (Last 3)" readOnly={readOnly} rows={form.training} setRows={setRows("training")}
        blank={{ course: "", conductedBy: "", fromDate: "", toDate: "", description: "" }}
        fields={[{ key: "course", label: "Course" }, { key: "conductedBy", label: "Conducted By" }, { key: "fromDate", label: "From", type: "date" }, { key: "toDate", label: "To", type: "date" }, { key: "description", label: "Description" }]} />

      <RepeatingSection title="Emergency Contacts" readOnly={readOnly} rows={form.emergency_contacts} setRows={setRows("emergency_contacts")}
        blank={{ name: "", relationship: "", address: "", contactNumber: "" }}
        fields={[{ key: "name", label: "Name" }, { key: "relationship", label: "Relationship" }, { key: "address", label: "Address" }, { key: "contactNumber", label: "Contact Number" }]} />

      <RepeatingSection title="References" readOnly={readOnly} rows={form.references_json} setRows={setRows("references_json")}
        blank={{ name: "", contactNo: "", email: "", relationship: "" }}
        fields={[{ key: "name", label: "Name" }, { key: "contactNo", label: "Contact No." }, { key: "email", label: "Email" }, { key: "relationship", label: "Relationship" }]} />

      <div style={{ marginBottom: 18 }}>
        <strong style={{ fontSize: 13 }}>Declaration</strong>
        <div className="row3" style={{ marginTop: 6 }}>
          <SelectField label="Criminal Charges" readOnly={readOnly} options={YES_NO} value={form.criminal_charges} onChange={set("criminal_charges")} />
          <SelectField label="Relocation Objection" readOnly={readOnly} options={YES_NO} value={form.relocation_objection} onChange={set("relocation_objection")} />
          <SelectField label="Reference Check Consent" readOnly={readOnly} options={YES_NO} value={form.reference_check_consent} onChange={set("reference_check_consent")} />
        </div>
        {form.criminal_charges === "Yes" && (
          <div className="field"><label>Criminal Charges — Details</label><textarea disabled={readOnly} rows={2} value={form.criminal_charges_detail || ""} onChange={(e) => set("criminal_charges_detail")(e.target.value)} /></div>
        )}
        {form.relocation_objection === "Yes" && (
          <div className="field"><label>Relocation Objection — Reason</label><textarea disabled={readOnly} rows={2} value={form.relocation_reason || ""} onChange={(e) => set("relocation_reason")(e.target.value)} /></div>
        )}
        <div className="row3">
          <SelectField label="Relatives At Company" readOnly={readOnly} options={YES_NO} value={form.relatives_at_company} onChange={set("relatives_at_company")} />
        </div>
        {form.relatives_at_company === "Yes" && (
          <div className="field"><label>Relatives At Company — Details</label><textarea disabled={readOnly} rows={2} value={form.relatives_detail || ""} onChange={(e) => set("relatives_detail")(e.target.value)} /></div>
        )}
      </div>
    </div>
  );
}

// Used inside EmployeeDetailPage's tab bar. `employee` is the mapped camelCase employee record
// from the global store (for the photo + name header); the form itself is fetched/saved locally.
export function EmployeeOnboardingTab({ dispatch, employee, isAdmin, userId }) {
  const isOwner = employee.id === userId;
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deciding, setDeciding] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [showReject, setShowReject] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [adminEditing, setAdminEditing] = useState(false);
  const [inviteUrl, setInviteUrl] = useState("");
  const [invitingAction, setInvitingAction] = useState(""); // "" | "link" | "email"
  const [inviteCopied, setInviteCopied] = useState(false);
  const [inviteSent, setInviteSent] = useState(false);

  const load = () => {
    setLoading(true); setError("");
    const req = isOwner ? api.hr.myOnboarding() : api.hr.onboardingFor(employee.id);
    return req.then((data) => setForm(normalizeForm(data)))
      .catch((err) => setError(err instanceof ApiError ? err.message : "Couldn't load the form."))
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, [employee.id]);

  // An employee can edit their own form any time before it's approved — Draft, Submitted or
  // Rejected — matching the backend's own PATCH /onboarding/me gate; only Approved locks it.
  // Admin/HR can always edit it, even once Approved — e.g. to fix a typo spotted later — via the
  // explicit "Edit" toggle below, so a submitted or approved form doesn't sit silently unlocked
  // by default.
  const canEdit = isOwner ? form?.status !== "Approved" : (isAdmin && (["Draft", "Rejected"].includes(form?.status) || adminEditing));

  const save = async () => {
    setSaving(true); setError(""); setSaved(false);
    try {
      if (isOwner) await api.hr.saveMyOnboarding(toPayload(form));
      else await api.hr.saveOnboardingFor(employee.id, toPayload(form));
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save — please try again.");
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    setSubmitting(true); setError("");
    try {
      await (isOwner ? api.hr.saveMyOnboarding(toPayload(form)) : api.hr.saveOnboardingFor(employee.id, toPayload(form)));
      await api.hr.submitMyOnboarding();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't submit — please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const decide = async (status) => {
    setDeciding(true); setError("");
    try {
      await api.hr.decideOnboarding(employee.id, status, status === "Rejected" ? rejectReason : undefined);
      setShowReject(false); setRejectReason("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't record the decision — please try again.");
    } finally {
      setDeciding(false);
    }
  };

  const downloadPdf = async () => {
    setDownloading(true); setError("");
    try {
      const blob = await api.hr.onboardingPdf(employee.id);
      downloadBlob(`Employee-Details-Form-${employee.id}.pdf`, blob);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't generate the PDF — please try again.");
    } finally {
      setDownloading(false);
    }
  };

  const copyInviteLink = async () => {
    setInvitingAction("link"); setError(""); setInviteSent(false);
    try {
      const { url } = await api.hr.generateOnboardingInvite(employee.id);
      setInviteUrl(url);
      navigator.clipboard.writeText(url).catch(() => {});
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 2500);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't generate the invite link — please try again.");
    } finally {
      setInvitingAction("");
    }
  };

  const emailInviteLink = async () => {
    setInvitingAction("email"); setError(""); setInviteCopied(false);
    try {
      const { url } = await api.hr.emailOnboardingInvite(employee.id);
      setInviteUrl(url);
      setInviteSent(true);
      setTimeout(() => setInviteSent(false), 4000);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send the invite email — please try again.");
    } finally {
      setInvitingAction("");
    }
  };

  const canEditPhoto = isAdmin || isOwner;
  const handlePhotoChange = async (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = "";
    if (!file) return;
    setUploadingPhoto(true);
    try {
      await dispatch({ type: "SET_EMPLOYEE_PHOTO", employeeId: employee.id, file });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't upload photo — please try again.");
    } finally {
      setUploadingPhoto(false);
    }
  };

  if (loading || !form) return <Empty icon={FileText} text="Loading employee details form…" />;

  return (
    <div style={{ maxWidth: 900 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
          <div style={{ position: "relative", width: 96, height: 112, flexShrink: 0 }}>
            {employee.photoUrl ? (
              <img src={employee.photoUrl} alt={employee.name} style={{ width: 96, height: 112, borderRadius: 8, objectFit: "cover", border: "1px solid var(--hair)" }} />
            ) : (
              <div style={{ width: 96, height: 112, borderRadius: 8, border: "1px solid var(--hair)", background: "var(--page)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: "var(--ink-soft)", textAlign: "center", padding: 6 }}>
                No photo on file
              </div>
            )}
            {canEditPhoto && (
              <label style={{ position: "absolute", bottom: -6, right: -6, width: 24, height: 24, borderRadius: "50%", background: "var(--brand)",
                display: "flex", alignItems: "center", justifyContent: "center", cursor: uploadingPhoto ? "wait" : "pointer", border: "2px solid #fff", opacity: uploadingPhoto ? 0.6 : 1 }} title="Update photo">
                <Camera size={12} color="#fff" />
                <input type="file" accept="image/*" style={{ display: "none" }} onChange={handlePhotoChange} disabled={uploadingPhoto} />
              </label>
            )}
          </div>
          <div>
            <Stamp tone={form.status === "Approved" ? "success" : form.status === "Rejected" ? "danger" : form.status === "Submitted" ? "warning" : "neutral"}>{form.status}</Stamp>
            {form.submitted_at && <div className="mono" style={{ fontSize: 11, color: "var(--ink-soft)", marginTop: 6 }}>Submitted {new Date(form.submitted_at).toLocaleDateString()}</div>}
            {form.status === "Rejected" && form.rejection_reason && <div className="side-note" style={{ marginTop: 8, maxWidth: 360 }}>Rejected: {form.rejection_reason}</div>}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {form.status === "Approved" && <button className="btn btn-sm" disabled={downloading} onClick={downloadPdf}><Download size={13} /> {downloading ? "Generating…" : "Download PDF"}</button>}
          {isAdmin && ["Submitted", "Approved"].includes(form.status) && (
            adminEditing
              ? <button className="btn btn-sm" onClick={() => setAdminEditing(false)}><Check size={13} /> Done editing</button>
              : <button className="btn btn-sm" onClick={() => setAdminEditing(true)}><Pencil size={13} /> Edit</button>
          )}
          {isAdmin && form.status === "Submitted" && !showReject && (
            <>
              <button className="btn btn-sm btn-primary" disabled={deciding} onClick={() => decide("Approved")}><Check size={13} /> Approve</button>
              <button className="btn btn-sm" style={{ color: "var(--danger)" }} disabled={deciding} onClick={() => setShowReject(true)}><X size={13} /> Reject</button>
            </>
          )}
          {isAdmin && ["Draft", "Rejected"].includes(form.status) && (
            <>
              <button className="btn btn-sm" disabled={!!invitingAction} onClick={copyInviteLink}>
                {invitingAction === "link" ? <Link2 size={13} /> : inviteCopied ? <Check size={13} /> : <Copy size={13} />} {inviteCopied ? "Copied" : "Copy invite link"}
              </button>
              <button className="btn btn-sm" disabled={!!invitingAction} onClick={emailInviteLink}>
                <Mail size={13} /> {invitingAction === "email" ? "Sending…" : inviteSent ? "Sent" : "Email invite link"}
              </button>
            </>
          )}
        </div>
      </div>

      {inviteUrl && (
        <div className="side-note" style={{ marginBottom: 16, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="mono" style={{ fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, minWidth: 180 }}>{inviteUrl}</span>
          {inviteSent && <span style={{ fontSize: 12, color: "var(--success)" }}>Emailed to {employee.email || "the employee"}</span>}
        </div>
      )}

      {showReject && (
        <div className="side-note" style={{ marginBottom: 16, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input placeholder="Reason for rejection" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} style={{ flex: 1, minWidth: 200 }} />
          <button className="btn btn-sm" style={{ color: "var(--danger)" }} disabled={deciding} onClick={() => decide("Rejected")}>Confirm reject</button>
          <button className="btn btn-sm btn-ghost" onClick={() => setShowReject(false)}>Cancel</button>
        </div>
      )}

      <EmployeeOnboardingFormFields form={form} setForm={setForm} readOnly={!canEdit} />

      {error && <div className="side-note" style={{ borderColor: "#EFC3BC", background: "var(--danger-tint)", marginTop: 12 }}>{error}</div>}

      {canEdit && (
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
          <button className="btn btn-sm" disabled={saving} onClick={save}><Save size={14} /> {saved ? "Saved" : adminEditing ? "Save" : "Save draft"}</button>
          {isOwner && ["Draft", "Rejected"].includes(form.status) && <button className="btn btn-primary" disabled={submitting} onClick={submit}><Send size={14} /> {submitting ? "Submitting…" : "Submit"}</button>}
        </div>
      )}
    </div>
  );
}

// Read-only "Employee Details Form" view for the HR profile's Overview tab — same photo +
// field layout as EmployeeOnboardingTab, minus every workflow control (approve/reject, invite
// links, PDF download, edit). Lets an admin (or the employee themselves) see the full form at a
// glance without clicking into the separate Onboarding tab. Silently renders nothing if the
// viewer is neither the employee nor an admin, since the backend would 403 that fetch anyway.
export function EmployeeOnboardingSummary({ employee, isOwner, isAdmin }) {
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (!isOwner && !isAdmin) { setLoading(false); return; }
    setLoading(true);
    const req = isOwner ? api.hr.myOnboarding() : api.hr.onboardingFor(employee.id);
    req.then((data) => setForm(normalizeForm(data))).finally(() => setLoading(false));
  }, [employee.id, isOwner, isAdmin]);

  if (!isOwner && !isAdmin) return null;
  if (loading) return <Empty icon={FileText} text="Loading employee details form…" />;
  if (!form || form.status === "Draft") return null; // nothing filled in yet — the Onboarding tab is where that happens

  return (
    <div style={{ marginTop: 24 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <strong style={{ fontSize: 14 }}>Employee Details Form</strong>
        <Stamp tone={form.status === "Approved" ? "success" : form.status === "Rejected" ? "danger" : "warning"}>{form.status}</Stamp>
      </div>
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start", marginBottom: 16 }}>
        {employee.photoUrl ? (
          <img src={employee.photoUrl} alt={employee.name} style={{ width: 96, height: 112, borderRadius: 8, objectFit: "cover", border: "1px solid var(--hair)", flexShrink: 0 }} />
        ) : (
          <div style={{ width: 96, height: 112, borderRadius: 8, border: "1px solid var(--hair)", background: "var(--page)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, color: "var(--ink-soft)", textAlign: "center", padding: 6, flexShrink: 0 }}>
            No photo on file
          </div>
        )}
        <div style={{ fontSize: 12.5, color: "var(--ink-soft)" }}>
          {form.submitted_at && <div>Submitted {new Date(form.submitted_at).toLocaleDateString()}</div>}
          {form.status === "Rejected" && form.rejection_reason && <div style={{ marginTop: 4 }}>Rejected: {form.rejection_reason}</div>}
        </div>
      </div>
      <EmployeeOnboardingFormFields form={form} setForm={() => {}} readOnly />
    </div>
  );
}

// Top-level page for the "Employee Onboarding" nav item — admin/HR sees the aggregate list;
// everyone else never reaches this (App.jsx routes a non-admin straight into the Onboarding tab
// on their own profile instead, same as the Leave/Punch requests pattern).
export function EmployeeOnboardingListPage({ rows, loading, onOpen }) {
  if (loading) return <Empty icon={FileText} text="Loading…" />;
  if (rows.length === 0) return <div className="agw-card" style={{ color: "var(--ink-soft)" }}>No employees found.</div>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {rows.map((r, i) => (
        <div key={r.user_id} className="agw-card row-card" style={{ padding: "12px 16px", cursor: "pointer", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }} onClick={() => onOpen(r.user_id)}>
          <span className="mono" style={{ fontSize: 12, color: "var(--ink-soft)", width: 18, flexShrink: 0 }}>{i + 1}</span>
          <div style={{ flex: "1 1 200px", minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 500 }}>{r.name}</div>
            <div style={{ fontSize: 11.5, color: "var(--ink-soft)" }}>{[r.emp_code, r.designation].filter(Boolean).join(" · ")}</div>
          </div>
          <Stamp tone={r.status === "Approved" ? "success" : r.status === "Rejected" ? "danger" : r.status === "Submitted" ? "warning" : "neutral"}>{r.status || "Draft"}</Stamp>
          <span className="mono" style={{ fontSize: 12, color: "var(--ink-soft)" }}>{r.submitted_at ? new Date(r.submitted_at).toLocaleDateString() : "—"}</span>
          <span style={{ marginLeft: "auto" }} onClick={(e) => e.stopPropagation()}><button className="btn btn-sm btn-ghost" onClick={() => onOpen(r.user_id)}>Open</button></span>
        </div>
      ))}
    </div>
  );
}

// The unauthenticated counterpart of EmployeeOnboardingTab — reached at /employee-invite/:token
// (see App.jsx's root-level path check), bypassing the login gate and the whole CRM shell
// entirely. Talks to the backend with plain fetch, deliberately not api.js, since that module is
// built around a Bearer-token auth flow this page has no part of. Same shape as
// PublicOnboardingPage in onboardingForm.jsx.
export function PublicEmployeeOnboardingPage({ token }) {
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(null);
  const [employeeName, setEmployeeName] = useState("");
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/public/employee-onboarding/${token}`)
      .then(async (res) => { if (!res.ok) throw new Error("not found"); return res.json(); })
      .then((data) => {
        if (cancelled) return;
        setEmployeeName(data.employee_name || "");
        setForm(normalizeForm(data));
      })
      .catch(() => { if (!cancelled) setNotFound(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [token]);

  const save = async () => {
    setSaving(true); setError(""); setSaved(false);
    try {
      const res = await fetch(`/api/public/employee-onboarding/${token}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(toPayload(form)),
      });
      if (!res.ok) throw new Error("save failed");
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError("Couldn't save — please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    setSubmitting(true); setError("");
    try {
      const res = await fetch(`/api/public/employee-onboarding/${token}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(toPayload(form)),
      });
      if (!res.ok) throw new Error("save failed");
      const res2 = await fetch(`/api/public/employee-onboarding/${token}/submit`, { method: "POST" });
      if (!res2.ok) throw new Error("submit failed");
      setForm((f) => ({ ...f, status: "Submitted" }));
    } catch {
      setError("Couldn't submit — please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const pageStyle = { minHeight: "100vh", background: "var(--page)", padding: "32px 16px", display: "flex", justifyContent: "center" };
  const cardStyle = { width: "100%", maxWidth: 900, background: "var(--surface)", borderRadius: 14, padding: "32px 36px 28px", boxShadow: "0 1px 3px rgba(0,0,0,0.08)" };

  if (loading) return <div className="agw" style={pageStyle}><style>{CSS}</style><div style={cardStyle}>Loading form…</div></div>;
  if (notFound) return <div className="agw" style={pageStyle}><style>{CSS}</style><div style={cardStyle}>This invite link is invalid or has expired. Please contact HR for a new one.</div></div>;

  return (
    <div className="agw" style={pageStyle}>
      <style>{CSS}</style>
      <div style={cardStyle}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 26, fontWeight: 700, letterSpacing: ".01em" }}>Employee Details Form</h1>
            <div style={{ fontSize: 12.5, color: "var(--ink-soft)", marginTop: 4 }}>{employeeName}</div>
          </div>
          <div style={{ textAlign: "right", flexShrink: 0 }}>
            <img src="/logo-address-gateway.png" alt="Address Gateway" style={{ height: 34, marginBottom: 6 }} />
            <div style={{ fontSize: 10, color: "var(--ink-soft)", lineHeight: 1.5 }}>
              Address Gateway Building<br />D Ring Road, Doha, Qatar<br />Call: 44434912, Email: startup@addressgateway.com<br />www.addressgateway.com
            </div>
          </div>
        </div>
        <div style={{ borderTop: "1px solid var(--hair)", margin: "18px 0 16px" }} />

        {form.status === "Approved" ? (
          <div className="side-note" style={{ borderColor: "var(--success)", marginBottom: 20 }}>
            Your details have been approved. Contact HR if anything needs to change.
          </div>
        ) : form.status === "Submitted" ? (
          <div className="side-note" style={{ borderColor: "var(--success)", marginBottom: 20 }}>
            Thank you — your details have been submitted and are now with HR for review. You can still make changes below if needed.
          </div>
        ) : (
          <p className="modal-sub" style={{ marginTop: 0, marginBottom: 20 }}>Please fill in your details below. If you're unsure about something, leave it blank and HR will follow up.</p>
        )}

        <EmployeeOnboardingFormFields form={form} setForm={setForm} readOnly={form.status === "Approved"} />

        {error && <div className="side-note" style={{ borderColor: "#EFC3BC", background: "var(--danger-tint)", marginTop: 12 }}>{error}</div>}
        {form.status !== "Approved" && (
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 20 }}>
            <button className="btn" disabled={saving} onClick={save}>{saved ? "Saved" : "Save draft"}</button>
            {["Draft", "Rejected"].includes(form.status) && <button className="btn btn-primary" disabled={submitting} onClick={submit}>{submitting ? "Submitting…" : "Submit"}</button>}
          </div>
        )}
      </div>
    </div>
  );
}
