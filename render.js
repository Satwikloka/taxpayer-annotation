// Reference renderer for the Tax Form Annotation spec.
// Usage: node render.js [annotation] [data] [blankPdf] [out]
// Proves the spec is implementable by "a stranger with their proprietary code":
// it knows nothing about taxes — it only follows the annotation file.
const fs = require("fs");
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");
const { JSONPath } = require("jsonpath-plus");
const Ajv = require("ajv");

const [annPath = "annotation-1040.json", dataPath = "data.json",
       formPath = "blank-1040.pdf", outPath = "output.pdf"] = process.argv.slice(2);

// ---------- 1. VALIDATE ----------
const schema = JSON.parse(fs.readFileSync("schema.json", "utf8"));
const ann = JSON.parse(fs.readFileSync(annPath, "utf8"));
const ajv = new Ajv({ allErrors: true });
if (!ajv.validate(schema, ann)) {
  console.error("Annotation file is INVALID:");
  for (const e of ajv.errors) console.error(`  ${e.instancePath} ${e.message}`);
  process.exit(1);
}
console.log(`✔ ${annPath} validates against schema.json`);
console.log(`✔ form ${ann.meta.formId} / TY${ann.meta.taxYear} / rev ${ann.meta.revision}`);

// ---------- 2. RESOLVE ----------
const data = JSON.parse(fs.readFileSync(dataPath, "utf8"));
const resolveAbs = (path) => JSONPath({ path, json: data })[0];
const resolveRel = (item, path) =>              // "@.a.b" -> item.a.b
  path.replace(/^@\./, "").split(".").reduce((o, k) => (o == null ? o : o[k]), item);

// ---------- 3. FORMAT ----------
function formatValue(raw, field) {
  const f = field.format || {};
  if (raw == null) return null;
  if (field.type === "currency") {
    const num = Number(raw);
    const neg = num < 0;
    let s = Math.abs(num).toFixed(f.decimals ?? 0);
    if (f.thousands) s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return neg ? (f.negative === "minus" ? `-${s}` : `(${s})`) : s;
  }
  if (field.type === "date") {
    const [Y, M, D] = String(raw).split("-");
    const map = { "MM/DD/YYYY": `${M}/${D}/${Y}`, "MM-DD-YYYY": `${M}-${D}-${Y}`, "YYYY-MM-DD": `${Y}-${M}-${D}` };
    return map[f.dateFormat || "MM/DD/YYYY"];
  }
  return String(raw);
}

// ---------- 4. DRAW ----------
(async () => {
  const doc = await PDFDocument.load(fs.readFileSync(formPath));
  const fonts = { Helvetica: await doc.embedFont(StandardFonts.Helvetica) };
  const defFont = ann.defaults?.font || "Helvetica";
  const defSize = ann.defaults?.size || 10;
  const hex = (h) => rgb(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255));
  const defColor = hex(ann.defaults?.color || "#000000");

  function drawText(page, field, value, rect) {
    if (value == null || value === "") return;
    const H = page.getHeight();
    const font = fonts[field.format?.font || defFont];
    let size = field.format?.size || defSize;
    // overflow: shrink — reduce size until the value fits the rect width
    if ((field.overflow || "shrink") === "shrink") {
      while (size > 4 && font.widthOfTextAtSize(value, size) > rect.w) size -= 0.5;
    }
    const tw = font.widthOfTextAtSize(value, size);
    const align = field.format?.align || "left";
    const x = align === "right" ? rect.x + rect.w - tw
            : align === "center" ? rect.x + (rect.w - tw) / 2
            : rect.x;
    const yBase = H - rect.y - rect.h + (rect.h - size) / 2 + size * 0.18;
    page.drawText(value, { x, y: yBase, size, font, color: defColor });
  }

  function drawComb(page, field, value, rect) {
    if (value == null) return;
    const chars = String(value).split("");
    const cellW = rect.w / field.cells;
    const font = fonts[defFont];
    const size = Math.min(field.format?.size || defSize, rect.h - 6);
    const H = page.getHeight();
    chars.slice(0, field.cells).forEach((ch, i) => {
      const cw = font.widthOfTextAtSize(ch, size);
      page.drawText(ch, {
        x: rect.x + i * cellW + (cellW - cw) / 2,
        y: H - rect.y - rect.h + (rect.h - size) / 2 + size * 0.18,
        size, font, color: defColor
      });
    });
  }

  function drawField(page, field, value, rect) {
    if (field.type === "comb") return drawComb(page, field, value, rect);
    if (field.type === "checkbox") {
      if (value === field.checkedWhen.equals)
        drawText(page, { ...field, format: { align: "center", size: rect.h } },
                 field.mark || "X", rect);
      return;
    }
    drawText(page, field, formatValue(value, field), rect);
  }

  for (const field of ann.fields) {
    const page = doc.getPage(field.page - 1);
    if (field.type === "table") {
      const rows = JSONPath({ path: field.bind, json: data }) || [];
      rows.slice(0, field.maxRows).forEach((item, r) => {
        for (const col of field.columns) {
          const rect = { ...col.rect, y: col.rect.y + r * field.rowOffsetY };
          drawField(page, col, resolveRel(item, col.bind), rect);
        }
      });
      console.log(`✔ ${field.id}: ${Math.min(rows.length, field.maxRows)} row(s)`);
      continue;
    }
    const value = resolveAbs(field.bind);
    drawField(page, field, value, field.rect);
    console.log(`✔ ${field.id} <- ${field.bind} = ${JSON.stringify(value)}`);
  }

  fs.writeFileSync(outPath, await doc.save());
  console.log(`\n${outPath} written — same inputs will always produce this same output.`);
})();
