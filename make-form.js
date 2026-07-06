// Generates blank-1040.pdf — a faithful mock of the top of IRS Form 1040 page 1.
// Coordinates use the same top-left origin as the annotation spec (converted here).
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");
const fs = require("fs");

const W = 612, H = 792;
const y = (top) => H - top; // top-left -> pdf bottom-left for a baseline at `top`

(async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([W, H]);
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const gray = rgb(0.35, 0.35, 0.35);
  const line = rgb(0.15, 0.15, 0.15);

  const text = (s, top, x, size = 9, font = helv, color = gray) =>
    page.drawText(s, { x, y: y(top) - size, size, font, color });
  const box = (x, top, w, h, lw = 0.8) =>
    page.drawRectangle({ x, y: y(top) - h, width: w, height: h,
      borderColor: line, borderWidth: lw });
  const comb = (x, top, cellW, h, n) => {
    for (let i = 0; i < n; i++) box(x + i * cellW, top, cellW, h, 0.8);
  };

  // Header
  text("Form", 30, 40, 9, bold);
  text("1040 (MOCK)", 26, 66, 16, bold, line);
  text("U.S. Individual Income Tax Return", 30, 180, 11, bold, line);
  text("2025", 26, 520, 16, bold, line);
  text("For demonstration of the annotation spec — layout mirrors the official form.", 48, 40, 7);
  page.drawLine({ start: { x: 40, y: y(58) }, end: { x: 572, y: y(58) }, thickness: 1, color: line });

  // Name + SSN
  text("Name (first, last)", 72, 40, 8);
  box(40, 84, 280, 22);
  text("Your social security number", 72, 340, 8);
  comb(340, 84, 14, 22, 9);

  // Filing status
  text("Filing status:", 134, 40, 9, bold, line);
  box(140, 127, 10, 10); text("Single", 135, 154, 8);
  box(210, 127, 10, 10); text("MFJ", 135, 224, 8);
  box(300, 127, 10, 10); text("MFS", 135, 314, 8);
  box(390, 127, 10, 10); text("HOH", 135, 404, 8);
  box(470, 127, 10, 10); text("QSS", 135, 484, 8);

  // Dependents
  text("Dependents:", 172, 40, 9, bold, line);
  text("(1) Name", 190, 44, 7);
  text("(2) Social security number", 190, 260, 7);
  text("(3) Relationship to you", 190, 394, 7);
  for (let r = 0; r < 4; r++) {
    const top = 196 + r * 24;
    box(40, top, 200, 18);
    comb(260, top, 12, 18, 9);
    box(390, top, 150, 18);
  }

  // Income lines
  page.drawLine({ start: { x: 40, y: y(296) }, end: { x: 572, y: y(296) }, thickness: 0.5, color: line });
  text("1a", 312, 40, 9, bold, line);
  text("Wages, salaries, tips (see W-2 box 1)", 312, 62, 9);
  box(440, 302, 120, 20);
  text("2b", 342, 40, 9, bold, line);
  text("Taxable interest", 342, 62, 9);
  box(440, 332, 120, 20);
  text("8", 372, 40, 9, bold, line);
  text("Other income from Schedule 1 (may be negative)", 372, 62, 9);
  box(440, 362, 120, 20);

  // Signature date
  text("Date (MM/DD/YYYY)", 414, 40, 8);
  box(40, 422, 130, 20);

  fs.writeFileSync("blank-1040.pdf", await doc.save());
  console.log("blank-1040.pdf written");
})();
