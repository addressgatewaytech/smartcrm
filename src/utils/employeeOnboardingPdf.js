// Employee Details Form — branded, print-and-sign PDF matching the company's original paper form.
// Same visual language as onboardingFormPdf.js (numbered sections, teal accent bar, bordered
// cards, banded tables, closing signature block) but for the HR employee-onboarding record, and
// only ever generated once that record has been Approved.
const PDFDocument = require("pdfkit");
const { MARGIN, GRAY, INK, HAIR, registerFonts, fmtDate } = require("./pdfCommon");

const ACCENT = "#0D7288";
const ACCENT_TINT = "#E1F2F5";

const DISCLAIMER = "Employee Details Form — issued for HR records. Print, sign, and keep a hard copy.";

function drawBrandHeader(doc, rightX, y) {
  const path = require("path");
  const logoPath = path.join(__dirname, "../../frontend/public/logo-address-gateway.png");
  const logoHeight = 30;
  const logoWidth = logoHeight * (1410 / 613);
  doc.image(logoPath, rightX - logoWidth, y, { height: logoHeight });
  let ty = y + logoHeight + 5;
  doc.font("Inter").fontSize(8).fillColor(GRAY)
    .text("Address Gateway Building, D Ring Road, Doha, Qatar", MARGIN, ty, { width: rightX - MARGIN, align: "right" });
  ty = doc.y;
  doc.text("Call: 44434912 · startup@addressgateway.com · www.addressgateway.com", MARGIN, ty, { width: rightX - MARGIN, align: "right" });
  doc.fillColor(INK);
  return doc.y;
}

function drawPoweredByBadge(doc, x, y) {
  const path = require("path");
  const smartLogoPath = path.join(__dirname, "../../frontend/public/logo-smart-crm.png");
  const smartAspect = 294 / 157;
  doc.font("Inter").fontSize(7).fillColor(GRAY).text("POWERED BY", x, y, { characterSpacing: 0.6 });
  const badgeY = doc.y + 3;
  const badgeH = 22;
  const logoH = 13;
  const logoW = logoH * smartAspect;
  const badgeW = logoW + 20;
  doc.roundedRect(x, badgeY, badgeW, badgeH, 5).fill("#1B2028");
  doc.image(smartLogoPath, x + 10, badgeY + (badgeH - logoH) / 2, { height: logoH });
  doc.fillColor(INK);
  return badgeY + badgeH;
}

function sectionHeading(doc, number, title, x, y, width) {
  doc.rect(x, y, 3, 16).fill(ACCENT);
  doc.font("Inter-Bold").fontSize(11).fillColor(INK).text(`${number}  ${title.toUpperCase()}`, x + 10, y + 1, { width: width - 10, characterSpacing: 0.3 });
  doc.fillColor(INK);
  return doc.y + 8;
}

const yn = (v) => v || "—";

/**
 * @param {object} form - employee_onboarding row (snake_case, JSON columns already parsed arrays)
 * @param {object} emp - { name, emp_code, designation, photo_data, photo_mime }
 * @param {import('express').Response} res
 */
function generateEmployeeOnboardingPdf(form, emp, res) {
  const doc = new PDFDocument({ size: "A4", margin: MARGIN, bufferPages: true });
  registerFonts(doc);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="Employee-Details-Form-${form.user_id}.pdf"`);
  doc.pipe(res);

  const right = doc.page.width - MARGIN;
  const width = right - MARGIN;
  let y = MARGIN;

  drawPoweredByBadge(doc, MARGIN, y);
  const headerBottom = drawBrandHeader(doc, right, y);
  y = Math.max(doc.y, headerBottom) + 14;

  doc.moveTo(MARGIN, y).lineTo(right, y).strokeColor(ACCENT).lineWidth(2).stroke();
  y += 14;

  doc.font("Inter-Bold").fontSize(19).fillColor(INK).text("EMPLOYEE DETAILS", MARGIN, y);
  y = doc.y;
  doc.font("Inter-Bold").fontSize(19).fillColor(ACCENT).text("FORM", MARGIN, y);
  y = doc.y + 6;
  doc.font("Inter").fontSize(9).fillColor(GRAY).text(DISCLAIMER, MARGIN, y, { width });
  y = doc.y + 12;

  // Photo box, top-right of the meta strip; meta text fills the remaining width to its left.
  const photoW = 85, photoH = 100;
  const photoX = right - photoW;
  const metaW = width - photoW - 14;
  doc.roundedRect(photoX, y, photoW, photoH, 4).lineWidth(1).strokeColor(HAIR).stroke();
  if (emp.photo_data) {
    try {
      doc.save();
      doc.roundedRect(photoX, y, photoW, photoH, 4).clip();
      doc.image(emp.photo_data, photoX, y, { width: photoW, height: photoH, cover: [photoW, photoH] });
      doc.restore();
    } catch {
      doc.font("Inter").fontSize(8).fillColor(GRAY).text("Photo", photoX, y + photoH / 2 - 4, { width: photoW, align: "center" });
    }
  } else {
    doc.font("Inter").fontSize(8).fillColor(GRAY).text("No photo on file", photoX, y + photoH / 2 - 4, { width: photoW, align: "center" });
  }
  doc.fillColor(INK);

  doc.rect(MARGIN, y, metaW, 56).fill(ACCENT_TINT);
  doc.font("Inter-SemiBold").fontSize(12).fillColor(INK).text(emp.name || "", MARGIN + 10, y + 8, { width: metaW - 20 });
  doc.font("Inter").fontSize(8.5).fillColor(GRAY)
    .text(`Employee Code: ${emp.emp_code || "—"}`, MARGIN + 10, doc.y + 4, { width: metaW - 20 });
  doc.text(`Designation: ${emp.designation || "—"}`, MARGIN + 10, doc.y + 2, { width: metaW - 20 });
  doc.fillColor(INK);
  y += Math.max(photoH, 56) + 14;

  const ensureRoom = (needed) => {
    if (y + needed > doc.page.height - MARGIN - 30) { doc.addPage(); y = MARGIN; }
  };

  const fieldRow = (pairs) => {
    ensureRoom(18);
    const colW = width / pairs.length;
    pairs.forEach(([label, value], i) => {
      doc.font("Inter-SemiBold").fontSize(8).fillColor(GRAY).text(label, MARGIN + i * colW, y, { width: colW - 8 });
      doc.font("Inter").fontSize(9.5).fillColor(INK).text(value || "—", MARGIN + i * colW, doc.y, { width: colW - 8 });
    });
    y = doc.y + 8;
  };

  // 01 — Personal
  y = sectionHeading(doc, "01", "Personal Details", MARGIN, y, width);
  fieldRow([["First Name", form.first_name], ["Middle Name", form.middle_name], ["Last Name", form.last_name]]);
  fieldRow([["Father's Name", form.father_name], ["Mother's Name", form.mother_name], ["Mother's Maiden Name", form.mother_maiden_name]]);
  fieldRow([["Religion", form.religion], ["Gender", form.gender], ["Marital Status", form.marital_status]]);
  fieldRow([["Pregnant", form.pregnant], ["Spouse Name", form.spouse_name], ["Spouse DOB", fmtDate(form.spouse_dob)]]);
  y += 4;

  // 02 — Passport & Visa
  ensureRoom(24);
  y = sectionHeading(doc, "02", "Passport & Visa", MARGIN, y, width);
  fieldRow([["Passport Number", form.passport_number], ["Issue Date", fmtDate(form.passport_issue_date)], ["Issue Place", form.passport_issue_place]]);
  fieldRow([["Expiry Date", fmtDate(form.passport_expiry_date)], ["Visa Status", form.visa_status], ["Visa Sponsorship", form.visa_sponsorship]]);
  fieldRow([["NOC Available", form.noc_available], ["Resident Visa No.", form.resident_visa_no], ["Resident Visa Expiry", fmtDate(form.resident_visa_expiry)]]);
  y += 4;

  // 03 — Addresses
  ensureRoom(24);
  y = sectionHeading(doc, "03", "Addresses", MARGIN, y, width);
  fieldRow([["Qatar Address", form.qatar_address], ["Qatar P.O. Box", form.qatar_po_box], ["Qatar Telephone", form.qatar_telephone]]);
  fieldRow([["Home Address", form.home_address], ["Home City", form.home_city], ["Home Zip", form.home_zip]]);
  fieldRow([["Home P.O. Box", form.home_po_box], ["Home Country", form.home_country], ["Home Tele/Mobile", form.home_tele_mobile]]);
  y += 4;

  // Generic banded table for a repeating section.
  const drawTable = (number, title, columns, rows) => {
    if (!rows || !rows.length) return;
    ensureRoom(40);
    y = sectionHeading(doc, number, title, MARGIN, y, width);
    const colW = width / columns.length;
    doc.rect(MARGIN, y, width, 18).fill(INK);
    doc.font("Inter-SemiBold").fontSize(8).fillColor("#FFFFFF");
    columns.forEach((c, i) => doc.text(c.label, MARGIN + i * colW + 5, y + 5, { width: colW - 10 }));
    doc.fillColor(INK);
    y += 18;
    rows.forEach((row, i) => {
      ensureRoom(16);
      if (i % 2 === 1) doc.rect(MARGIN, y, width, 16).fill("#F5F6F6");
      doc.font("Inter").fontSize(8.5).fillColor(INK);
      columns.forEach((c, ci) => doc.text(yn(row[c.key]), MARGIN + ci * colW + 5, y + 4, { width: colW - 10 }));
      y += 16;
    });
    y += 12;
  };

  drawTable("04", "Dependents", [
    { key: "name", label: "Name" }, { key: "relationship", label: "Relationship" },
    { key: "dob", label: "DOB" }, { key: "occupation", label: "Occupation" },
  ], (form.dependents || []).filter((r) => r.name));

  drawTable("05", "Education", [
    { key: "school", label: "School / University" }, { key: "placeCountry", label: "Place & Country" },
    { key: "fromYear", label: "From" }, { key: "toYear", label: "To" },
    { key: "certificate", label: "Certificate" }, { key: "specialization", label: "Specialization" },
  ], (form.education || []).filter((r) => r.school));

  drawTable("06", "Languages", [
    { key: "language", label: "Language" }, { key: "understand", label: "Understand" },
    { key: "write", label: "Write" }, { key: "speak", label: "Speak" },
  ], (form.languages || []).filter((r) => r.language));

  drawTable("07", "Computer Skills", [
    { key: "program", label: "Program" }, { key: "level", label: "Level" },
  ], (form.computer_skills || []).filter((r) => r.program));

  drawTable("08", "Training (Last 3)", [
    { key: "course", label: "Course" }, { key: "conductedBy", label: "Conducted By" },
    { key: "fromDate", label: "From" }, { key: "toDate", label: "To" }, { key: "description", label: "Description" },
  ], (form.training || []).filter((r) => r.course));

  drawTable("09", "Emergency Contacts", [
    { key: "name", label: "Name" }, { key: "relationship", label: "Relationship" },
    { key: "address", label: "Address" }, { key: "contactNumber", label: "Contact Number" },
  ], (form.emergency_contacts || []).filter((r) => r.name));

  drawTable("10", "References", [
    { key: "name", label: "Name" }, { key: "contactNo", label: "Contact No." },
    { key: "email", label: "Email" }, { key: "relationship", label: "Relationship" },
  ], (form.references_json || []).filter((r) => r.name));

  // 11 — Declaration
  ensureRoom(60);
  y = sectionHeading(doc, "11", "Declaration", MARGIN, y, width);
  fieldRow([["Criminal Charges", form.criminal_charges], ["Relocation Objection", form.relocation_objection], ["Reference Check Consent", form.reference_check_consent]]);
  if (form.criminal_charges === "Yes" && form.criminal_charges_detail) {
    ensureRoom(16);
    doc.font("Inter-SemiBold").fontSize(8).fillColor(GRAY).text("Criminal Charges — Details", MARGIN, y, { width });
    doc.font("Inter").fontSize(9.5).fillColor(INK).text(form.criminal_charges_detail, MARGIN, doc.y, { width });
    y = doc.y + 8;
  }
  if (form.relocation_objection === "Yes" && form.relocation_reason) {
    ensureRoom(16);
    doc.font("Inter-SemiBold").fontSize(8).fillColor(GRAY).text("Relocation Objection — Reason", MARGIN, y, { width });
    doc.font("Inter").fontSize(9.5).fillColor(INK).text(form.relocation_reason, MARGIN, doc.y, { width });
    y = doc.y + 8;
  }
  fieldRow([["Relatives At Company", form.relatives_at_company]]);
  if (form.relatives_at_company === "Yes" && form.relatives_detail) {
    ensureRoom(16);
    doc.font("Inter-SemiBold").fontSize(8).fillColor(GRAY).text("Relatives At Company — Details", MARGIN, y, { width });
    doc.font("Inter").fontSize(9.5).fillColor(INK).text(form.relatives_detail, MARGIN, doc.y, { width });
    y = doc.y + 8;
  }
  y += 4;

  // Declaration statement & signature
  ensureRoom(120);
  y = sectionHeading(doc, "12", "Certification & Signature", MARGIN, y, width);
  doc.font("Inter").fontSize(9).fillColor(INK).text(
    "I certify that the information provided in this form is true, complete and accurate to the best of my knowledge, and I understand that any false statement may be grounds for disciplinary action, including termination.",
    MARGIN, y, { width }
  );
  y = doc.y + 36;

  const sigColW = (width - 30) / 2;
  const drawSignatureLine = (label, sx) => {
    doc.moveTo(sx, y).lineTo(sx + sigColW, y).strokeColor(HAIR).lineWidth(1).stroke();
    doc.font("Inter-SemiBold").fontSize(9).fillColor(INK).text(label, sx, y + 6, { width: sigColW });
    doc.font("Inter").fontSize(8).fillColor(GRAY).text("Date: ____________________", sx, y + 22, { width: sigColW });
  };
  drawSignatureLine("Employee Signature", MARGIN);
  drawSignatureLine("Manager Signature", MARGIN + sigColW + 30);
  doc.fillColor(INK);

  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.font("Inter").fontSize(7).fillColor(GRAY)
      .text(`${DISCLAIMER}  ·  Page ${i - range.start + 1} of ${range.count}`, MARGIN, doc.page.height - MARGIN - 14, { width: doc.page.width - MARGIN * 2, align: "center" });
  }

  doc.end();
}

module.exports = { generateEmployeeOnboardingPdf };
