# Tax Form Annotation Spec — v1.0

**Instead technical test — Engineer — Satwik**

A declarative, renderer-agnostic format for annotating fields/boxes on U.S. tax forms, so that any application — in any language — can print values from a deeply nested dataset into the correct boxes of an official form PDF.

## The idea in one paragraph

An annotation file is the **contract** between whoever measures a form and whoever builds a renderer. It answers, for every box on the form, the three questions a pen-holding machine would ask: **WHERE** is the box (`page` + `rect`), **WHICH** value goes in it (`bind`, a JSONPath into the taxpayer data), and **HOW** must it be written (`type` + `format` + `overflow`). Tax computation, data ingestion, and the rendering application itself are deliberately outside the contract — the spec receives one canonical taxpayer JSON containing final values only.

## Quick start

```bash
npm install
node make-form.js     # generates blank-1040.pdf (mock of Form 1040 page 1)
node render.js        # validates, binds, formats, prints -> output.pdf
```

`render.js` is the **reference renderer** (~120 lines, pdf-lib + jsonpath-plus + ajv). It proves a stranger can implement the spec: it knows nothing about taxes and only follows the annotation file.

> The bundled form is a faithful **mock** of Form 1040 page 1 so that coordinates are reproducible in this repo. The spec applies unchanged to the official IRS PDF — only the `rect` values differ, which is precisely what `meta.revision` exists to pin.

## Package contents

| File | Role |
|---|---|
| `annotation-1040.json` | The annotation — a real form annotated per this spec |
| `schema.json` | JSON Schema (draft-07) — machine-validates annotation files |
| `data.json` | Sample nested taxpayer data (arrays, deep paths, a negative amount) |
| `make-form.js` | Generates the blank mock form |
| `render.js` | Reference renderer: validate → resolve → format → draw |
| `output.pdf` | Rendered proof |

## Specification reference

### Top level

```jsonc
{
  "meta":     { /* identity & coordinate conventions */ },
  "defaults": { /* font, size, color inherited by all fields */ },
  "fields":   [ /* one entry per box on the form */ ]
}
```

### `meta` — identity and conventions

| Key | Meaning |
|---|---|
| `specVersion` | Version of this spec the file conforms to |
| `formId`, `taxYear`, `revision` | Pin the exact form layout. A renderer MUST refuse a template whose revision doesn't match — the IRS revises layouts yearly |
| `units` | `pt` (PDF points, 1/72") |
| `origin` | `top-left`. Humans and design tools measure from the top; renderers convert once to PDF-native bottom-left |
| `pageSize` | Sanity check against the loaded template |

### Fields — common keys

| Key | Meaning |
|---|---|
| `id` | Unique within the file |
| `label` | Documentation only |
| `type` | `text` \| `currency` \| `date` \| `checkbox` \| `comb` \| `table` |
| `page` | 1-based page number |
| `rect` | `{x, y, w, h}` from top-left, in points (all types except `table`, which positions via its columns) |
| `bind` | JSONPath into the data, e.g. `$.income.w2[0].wages`. Chosen over dot-paths because tax data is full of arrays and deep nesting |
| `format` | See below |
| `overflow` | `shrink` (default) \| `clip` \| `error` — what a renderer does when the value doesn't fit |

### `format`

| Key | Applies to | Meaning |
|---|---|---|
| `align` | text/currency/date | `left` \| `right` \| `center` |
| `decimals`, `thousands` | currency | Digits after the point; thousands separators |
| `negative` | currency | `parens` prints −1234.5 as `(1,234.50)` — the IRS convention — or `minus` |
| `dateFormat` | date | `MM/DD/YYYY` etc.; input is ISO `YYYY-MM-DD` |
| `font`, `size`, `color` | all | Override `defaults` per field |

Formatting lives **in the spec, not the renderer**, because two independent renderers must produce identical government forms — conventions are data.

### Type-specific keys

**`comb`** — `cells: n`. The rect divides into *n* equal cells, one character per cell (SSN = 9, EIN = 9). 

**`checkbox`** — `checkedWhen: { equals: <value> }` and optional `mark` (default `X`). The mark is drawn iff the bound value equals the given value. Radio groups are simply several checkboxes bound to the same path with different `equals` — exactly how filing status works on the 1040.

**`table`** — repeating rows (dependents, schedule lines): `bind` resolves to an array; `columns` are field templates positioned for row 0; each subsequent row shifts down by `rowOffsetY`, capped at `maxRows`. Column `bind`s are **relative** (`@.name`, `@.ssn`) into the current row item.

## Non-functional requirements the design serves

1. **Deterministic** — same annotation + same data ⇒ identical output.
2. **Renderer-agnostic** — pure data, no executable logic; implementable in any language.
3. **Validatable** — `schema.json` fails authoring mistakes loudly at write time, not render time. (It caught a real inconsistency during development: `rect` was wrongly required on `table` fields.)
4. **Versionable** — `formId + taxYear + revision` mean a 2025 annotation can never silently render onto a 2026 layout.
5. **Human-diffable** — plain JSON, reviewable in a pull request.

## Trade-offs

| Decision | Chose | Traded away | Why |
|---|---|---|---|
| Logic model | Declarative JSON | Arbitrary expressiveness | Safety + portability; no code execution inside the contract |
| Binding | JSONPath | Simplicity of dot-paths | Arrays, filters, deep nesting are non-negotiable in tax data |
| Positioning | Absolute coords + revision pin | Resilience to layout drift | Precision; yearly drift is handled by versioning, not fuzzy anchors |
| Formatting | In the spec | Renderer freedom | Independent renderers must agree on government forms |

*Where's CAP?* Deliberately absent — this is a stateless declarative contract, not a distributed data store. The trade-off discipline behind CAP applies; the theorem itself does not.

## Future enhancements (crawl → walk → run)

- **Walk:** `visibleWhen` conditional printing; overflow → continuation statements; computed display fields (e.g. sums) as *display-only* derivations; multi-form packages (1040 + schedules) with cross-form bindings.
- **Run:** a visual click-to-place annotation builder; OCR-assisted authoring when a new form is published; revision-migration tooling (diff two layouts, remap rects); a conformance test suite so third-party renderers can certify against the spec. Version management ranks first — yearly IRS revisions force it.
