// Sales Incentive report — one salesperson's incentive lines as a simple dated table, generated
// on demand (no stored copy) from whatever's in incentive_lines right now. Reuses the shared
// brand header/fonts from pdfCommon.js, same as every other document PDF in this app.
const PDFDocument = require("pdfkit");
const { MARGIN, GRAY, INK, HAIR, DARK_BG, registerFonts, money2, fmtDate, drawBrandHeader } = require("./pdfCommon");

const STATUS_LABEL = { estimated: "Pending Approval", verified: "Verified", paid: "Paid", rejected: "Rejected", revoked: "Revoked" };

/**
 * @param {string} salespersonName
 * @param {Array} lines - incentive_lines rows (snake_case), each with a `customer` column joined in
 * @param {import('express').Response} res
 */
function generateIncentiveReportPdf(salespersonName, lines, res) {
  const doc = new PDFDocument({ size: "A4", margin: MARGIN, bufferPages: true });
  registerFonts(doc);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="Incentive-Report-${salespersonName.replace(/[^a-z0-9]+/gi, "-")}.pdf"`);
  doc.pipe(res);

  const right = doc.page.width - MARGIN;
  let y = MARGIN;

  const headerBottom = drawBrandHeader(doc, right, y);
  doc.font("Inter-Bold").fontSize(18).fillColor(INK).text("SALES INCENTIVE REPORT", MARGIN, y);
  doc.font("Inter-SemiBold").fontSize(11).fillColor(INK).text(salespersonName, MARGIN, doc.y + 4);
  doc.font("Inter").fontSize(9).fillColor(GRAY).text(`Generated ${fmtDate(new Date().toISOString().slice(0, 10))}`, MARGIN, doc.y + 2);
  y = Math.max(doc.y, headerBottom) + 20;

  const totals = { estimated: 0, verified: 0, paid: 0 };
  lines.forEach((l) => { if (totals[l.status] != null) totals[l.status] += Number(l.final_amount); });

  doc.font("Inter-SemiBold").fontSize(9.5).fillColor(INK);
  [["Pending Approval", totals.estimated], ["Verified", totals.verified], ["Paid", totals.paid]].forEach(([label, val], i) => {
    const colW = (right - MARGIN) / 3;
    const x = MARGIN + i * colW;
    doc.font("Inter").fontSize(8.5).fillColor(GRAY).text(label.toUpperCase(), x, y, { width: colW, characterSpacing: 0.3 });
    doc.font("Inter-Bold").fontSize(13).fillColor(INK).text(`QAR ${money2(val)}`, x, doc.y + 2, { width: colW });
  });
  y = doc.y + 20;

  const colX = { date: MARGIN, customer: MARGIN + 70, quotation: MARGIN + 230, pf: MARGIN + 310, rate: MARGIN + 380, incentive: MARGIN + 430, status: MARGIN + 495 };
  const ensureRoom = (needed) => {
    if (y + needed > doc.page.height - MARGIN - 40) {
      doc.addPage();
      y = MARGIN;
    }
  };
  const drawTableHeader = () => {
    doc.rect(MARGIN, y, right - MARGIN, 20).fill(DARK_BG);
    doc.font("Inter-SemiBold").fontSize(8.5).fillColor("#FFFFFF");
    doc.text("Date", colX.date + 5, y + 6);
    doc.text("Customer", colX.customer, y + 6, { width: colX.quotation - colX.customer - 5 });
    doc.text("Quotation", colX.quotation, y + 6, { width: colX.pf - colX.quotation - 5 });
    doc.text("PF", colX.pf, y + 6, { width: colX.rate - colX.pf - 5, align: "right" });
    doc.text("Rate", colX.rate, y + 6, { width: colX.incentive - colX.rate - 5, align: "right" });
    doc.text("Incentive", colX.incentive, y + 6, { width: colX.status - colX.incentive - 5, align: "right" });
    doc.text("Status", colX.status, y + 6, { width: right - colX.status - 5 });
    doc.fillColor(INK);
    y += 20;
  };

  drawTableHeader();
  lines.forEach((l) => {
    ensureRoom(18);
    if (y === MARGIN) drawTableHeader();
    doc.font("Inter").fontSize(8.5).fillColor(INK);
    doc.text(fmtDate(l.created_at), colX.date + 5, y + 5, { width: colX.customer - colX.date - 5 });
    doc.text(l.customer || "", colX.customer, y + 5, { width: colX.quotation - colX.customer - 5 });
    doc.text(l.quotation_id, colX.quotation, y + 5, { width: colX.pf - colX.quotation - 5 });
    doc.text(money2(l.base_amount), colX.pf, y + 5, { width: colX.rate - colX.pf - 5, align: "right" });
    doc.text(`${(Number(l.rate) * 100).toFixed(1)}%`, colX.rate, y + 5, { width: colX.incentive - colX.rate - 5, align: "right" });
    doc.text(money2(l.final_amount), colX.incentive, y + 5, { width: colX.status - colX.incentive - 5, align: "right" });
    doc.text(STATUS_LABEL[l.status] || l.status, colX.status, y + 5, { width: right - colX.status - 5 });
    y += 18;
    doc.moveTo(MARGIN, y).lineTo(right, y).strokeColor(HAIR).stroke();
  });

  if (lines.length === 0) {
    doc.font("Inter").fontSize(10).fillColor(GRAY).text("No incentive lines yet.", MARGIN, y + 10);
  }

  doc.end();
}

module.exports = { generateIncentiveReportPdf };
