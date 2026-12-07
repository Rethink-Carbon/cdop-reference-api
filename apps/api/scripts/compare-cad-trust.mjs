// Reproducible comparison of one captured source record with the pinned CDOP v3 contract.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
const root = new URL("../../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const sourcePath = "examples/cad-trust/0.1.0/evidence/dashboard-project.json";
const source = JSON.parse(read(sourcePath));
const pin = JSON.parse(read("packages/cdop-schemas/UPSTREAM.json"));
assert.equal(pin.schema_version, "3.0.0");
const schemaPath = "schemas/v3/Full_List.schema.json";
const schemaText = read("packages/cdop-schemas/" + schemaPath);
assert.equal(createHash("sha256").update(schemaText).digest("hex"), pin.files[schemaPath]);
const old = JSON.parse(read("examples/cad-trust/0.2.0/mapping-report.json"));
assert.equal(createHash("sha256").update(read(sourcePath)).digest("hex"), old.sourceSha256);
const schema = JSON.parse(schemaText);
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
const rows = [];
const fragment = {};
const valueAt = (p) => p.split(".").reduce((v, k) => v?.[k], source);
function nodeAt(path) {
  return path
    .split(".")
    .reduce((s, k) => (/^\d+$/.test(k) ? s?.items : s?.properties?.[k]), schema);
}
function set(path, value) {
  let obj = fragment;
  const keys = path.split(".");
  keys.forEach((k, i) => {
    if (i === keys.length - 1) obj[k] = value;
    else obj = obj[k] ??= /^\d+$/.test(keys[i + 1]) ? [] : {};
  });
}
function row(sourceField, target, decision, note, value = valueAt(sourceField), emit = false) {
  const input = valueAt(sourceField);
  let fieldValid = null;
  if (target) {
    const s = nodeAt(target);
    assert(s, `Undeclared target ${target}`);
    fieldValid = ajv.compile(s)(value);
  }
  if (emit) {
    assert.equal(fieldValid, true, target);
    set(target, value);
  }
  rows.push({
    sourceField,
    sourceValue: input,
    target,
    targetValue: target ? value : null,
    decision,
    emitted: emit,
    fieldValid,
    note,
  });
}
row(
  "name",
  "project.project_name",
  "Copied",
  "Exact source title, even though it begins “Methodology”.",
  source.name,
  true,
);
row(
  "id",
  "project_registry_history.registrations.0.registry_project_id",
  "Copied",
  "Registry-local ID only; never use it as the global project ID.",
  source.id,
  true,
);
row(
  "warehouseProjectId",
  null,
  "Retained outside CDOP",
  "CAD Trust warehouse identity. No evidence establishes this as the globally unique CDOP project ID.",
);
row(
  "status",
  "project.status.0.project_status",
  "Proposed equivalence",
  "Same-name mapping to Registered; agreement on lifecycle semantics is still needed.",
  source.status,
  true,
);
set("project.status.0.is_current", true);
row(
  "statusDate",
  null,
  "Retained outside CDOP",
  "Source status timestamp. CDOP project status has no equivalent timestamp field. It is not a registration date or source last-modified time.",
);
row(
  "developer",
  "project_stakeholder.project_developer_name",
  "Copied",
  "Name only. No contact details, organisation ID or address are established.",
  source.developer,
  true,
);
row(
  "location.country",
  "project.location.0.country_name",
  "Copied",
  "Exact source country name.",
  source.location.country,
  true,
);
row(
  "location.country",
  "project.location.0.country_code",
  "Normalised",
  "India → ISO alpha-3 IND. Explicit country lookup; not a source-provided code.",
  "IND",
  true,
);
row(
  "location.region",
  "project.location.0.country_subdivision_name",
  "Copied",
  "State name; do not confuse it with CDOP’s M49 geographical region.",
  source.location.region,
  true,
);
row(
  "link",
  "project_registry_history.registrations.0.registry_project_link",
  "Copied",
  "Exact project-page URL. Not a registry homepage.",
  source.link,
  true,
);
row(
  "link",
  "project.current_registry_project_link",
  "Copied",
  "Same source project-page URL.",
  source.link,
  true,
);
row(
  "standard",
  "crediting_program.crediting_program.0.crediting_program_name",
  "Proposed equivalence",
  "Asia Carbon Institute is in this enum. Treating the dashboard standard as the issuing program needs confirmation; the program ID is absent.",
  source.standard,
  false,
);
row(
  "standard",
  "registry.registry_name",
  "Blocked by vocabulary",
  "Asia Carbon Institute is absent from the registry-name enum. Do not substitute another registry.",
  source.standard,
  false,
);
row(
  "methodology",
  "methodology.details.methodology_name",
  "Missing detail",
  "“Other” does not identify a methodology or version and is not an accepted methodology name.",
  source.methodology,
  false,
);
row(
  "sector",
  "project.mitigation.0.project_sector",
  "Proposed equivalence",
  "Candidate D35 category matches the wording. Confirm the classification; activity and mitigation type remain unknown.",
  "D35 - Electricity, gas, steam and air conditioning supply",
  false,
);
row(
  "description",
  null,
  "Missing source value",
  "JSON null: no project description supplied. Do not manufacture one from the title.",
);
row(
  "type",
  null,
  "Missing source value",
  "Literal string NULL is a missing-value marker, not a project type.",
);
row("tags", null, "Missing source value", "JSON null; no tags to translate.");
row(
  "coveredByNdc",
  null,
  "Unresolved meaning",
  "Unknown is not false, and does not establish Article 6 authorisation or a corresponding adjustment.",
);
row(
  "location.geoCoordinates",
  null,
  "Retained outside CDOP",
  "Parse into a supporting GeoJSON point. CDOP GIS geometry_type allows Polygon/MultiPolygon; a point cannot establish the project boundary or area.",
);
row(
  "coBenefits",
  null,
  "No records supplied",
  "Empty array means no co-benefit records in this snapshot, not proof the project has no benefits.",
);
row(
  "validation.body",
  null,
  "Missing source value",
  "Literal NULL: no validation organisation established.",
);
row(
  "validation.date",
  null,
  "Unresolved meaning",
  "A timestamp appears without a validation body, event ID, report or outcome. Do not claim a completed validation from this alone.",
);
row(
  "validation.verifications",
  null,
  "No records supplied",
  "No verification events supplied. Do not invent an audit or credential.",
);
for (const key of ["estimated", "issued", "retired", "available"])
  row(
    "units." + key,
    null,
    "Retained outside CDOP",
    "Dashboard aggregate is 0. Preserve it as reported; it does not establish event-level quantities, serial-number blocks, vintages or a completed estimate.",
  );
row(
  "units.unitMetric",
  null,
  "Retained outside CDOP",
  "tCO2e is the dashboard unit label. No unit/verification record exists to attach it to.",
);
for (const key of ["issuances", "documents", "watchlists"])
  row(
    key,
    null,
    "No records supplied",
    key === "watchlists"
      ? "No watchlist records supplied; retain source-only context."
      : "No records supplied in this snapshot; absence is not proof none exist elsewhere.",
  );
function leaves(v, p = "") {
  if (v && typeof v === "object" && !Array.isArray(v))
    return Object.entries(v).flatMap(([k, x]) => leaves(x, p ? `${p}.${k}` : k));
  return [p];
}
assert.deepEqual([...new Set(rows.map((r) => r.sourceField))].sort(), leaves(source).sort());
function coverage(v, s) {
  if (Array.isArray(v)) return v.forEach((x) => coverage(x, s.items));
  if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      assert(s.properties?.[k], k);
      coverage(x, s.properties[k]);
    }
}
coverage(fragment, schema);
assert(!fragment.project.project_id);
assert(!fragment.project.project_registration_date);
assert(!fragment.project.validation);
assert(!fragment.unit);
const coords = JSON.parse(source.location.geoCoordinates);
assert(Number.isFinite(coords.latitude) && Math.abs(coords.latitude) <= 90);
assert(Number.isFinite(coords.longitude) && Math.abs(coords.longitude) <= 180);
const point = {
  type: "Feature",
  properties: {
    sourceField: "location.geoCoordinates",
    meaning: "Source location point; not a project boundary",
    sourceCapturedOn: "2026-11-24",
  },
  geometry: { type: "Point", coordinates: [coords.longitude, coords.latitude] },
};
const validate = ajv.compile(schema);
const valid = validate(fragment);
assert.equal(valid, false);
const validation = {
  valid,
  scope: "Full List, without weakening the published required-field rules",
  errors: globalThis.structuredClone(validate.errors),
};
assert(
  validation.errors.every((e) => e.keyword === "required"),
  "Only missing-data errors are expected in the fragment",
);
const gaps = [
  [
    "Global project identity",
    "Agree/obtain project.project_id and propagate it to entity joins. Neither source identifier is automatically a global CDOP ID.",
  ],
  [
    "Registry and program",
    "Obtain controlled registry_id and crediting_program_id; confirm the program interpretation and add/agree ACI in the registry-name vocabulary.",
  ],
  [
    "Dates and history",
    "Obtain actual registration date, registration history and confirmed status semantics. The snapshot date and status timestamp cannot substitute.",
  ],
  [
    "Project and methodology",
    "Obtain description, activity/mitigation type, approved methodology ID/name/version and methodology-use history.",
  ],
  [
    "Location evidence",
    "Obtain a project boundary GIS file, its provenance and validity dates. The supplied point is insufficient.",
  ],
  [
    "Assessment and audit evidence",
    "Obtain additionality assessment, validation/verification records, VVB details and reports where applicable.",
  ],
  [
    "Credits and finance",
    "Obtain estimates, issuances, unit blocks, vintages, co-benefit and agreement information where applicable. Do not turn empty arrays or zero counters into fabricated records.",
  ],
  [
    "Source contract",
    "This is a captured dashboard /api/v1 response, not a confirmed CAD Trust v2 API response. Confirm that contract before calling this a complete standards mapping.",
  ],
];
const report = {
  mappingVersion: "0.3.0",
  sourceCapturedOn: "2026-11-24",
  reviewedOn: "2026-12-07",
  sourcePath,
  sourceSha256: old.sourceSha256,
  cdopRelease: "v3.0.0",
  cdopCommit: pin.commit,
  scope:
    "One real saved CAD Trust project, with our proposed partial CDOP translation. Not two independently published records.",
  rows,
  derivedFields: [
    {
      target: "project.status.0.is_current",
      value: true,
      reason: "Represents the current status at source capture, not a claim about today.",
    },
  ],
  missingInformation: gaps,
  validation,
};
const esc = (v) =>
  String(v).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const fmt = (v) => (typeof v === "string" ? v : JSON.stringify(v));
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>One project · CAD Trust and CDOP v3</title><link rel="icon" href="data:,"><style>
body{font:16px/1.55 system-ui,sans-serif;color:#152c32;background:#f5f7f6;margin:0}main{max-width:1400px;margin:auto;padding:40px 28px}h1{font-size:38px;line-height:1.15;max-width:900px}h2{margin-top:38px}a{color:#075e65}p{max-width:1000px}.eyebrow{color:#176b68;font-weight:700;letter-spacing:.08em}.notice{border-left:5px solid #c47f16;background:#fff3d8;padding:18px 24px}.cards,.json{display:grid;grid-template-columns:1fr 1fr;gap:20px}.card,pre{background:white;border:1px solid #d6e0dd;border-radius:8px;padding:20px}table{border-collapse:collapse;width:100%;background:white}td,th{text-align:left;vertical-align:top;padding:14px;border-bottom:1px solid #d6e0dd}th{background:#143e45;color:white}td:nth-child(1){width:12%}td:nth-child(2),td:nth-child(3){width:25%}code{font:12px/1.45 ui-monospace,monospace;overflow-wrap:anywhere}small{display:block;color:#516368;margin-top:8px}.tag{font-size:12px;font-weight:700;display:inline-block;padding:3px 7px;border-radius:4px;background:#edf0f2}.yes{background:#dcf2e9;color:#14583f}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;max-height:650px;overflow:auto}summary{cursor:pointer;font-weight:700}.scroll{overflow:auto}@media(max-width:760px){main{padding:24px 14px}.cards,.json{grid-template-columns:1fr}h1{font-size:28px}table{min-width:850px}}@media print{body{background:white}main{padding:0}pre{max-height:none}tr{break-inside:avoid}th{color:black;background:#eee}}</style><main>
<div class="eyebrow">RETHINK · WORKED MAPPING · 0.3.0</div><h1>The same project, through CAD Trust and CDOP v3</h1><p><strong>${esc(source.name)}</strong><br>Registry-local ID 1 · Asia Carbon Institute · India</p><div class="notice"><strong>This is a real source record and our partial translation.</strong> The CAD Trust snapshot was captured on 24 November 2026. The CDOP side is a proposed mapping checked against published v3.0.0, not a separately published registry record or a complete valid Full List. No live source refresh is implied.</div>
<div class="cards"><section class="card"><h2>CAD Trust source</h2><p>Dashboard /api/v1 snapshot. ${leaves(source).length} source fields are accounted for, including null values and empty arrays.</p><a href="https://data.climateactiondata.org/project?id=${source.warehouseProjectId}">Source project page</a></section><section class="card"><h2>CDOP v3 translation</h2><p>${rows.filter((r) => r.emitted).length} mapped values plus one derived current-status flag. Every emitted field has a declared schema path and passes its field constraints. <strong>Full List validation fails</strong> because required information is missing.</p><a href="https://github.com/Carbon-Data-Open-Protocol/Carbon-Data-Open-Protocol/tree/${pin.commit}/json_schema">Pinned v3 schemas</a></section></div>
<nav aria-label="Download comparison data"><a href="cad-trust-source.json" download>CAD Trust source JSON</a> · <a href="cdop-fragment.json" download>CDOP v3 JSON</a> · <a href="mapping-report.json" download>Full mapping report</a> · <a href="source-location.geojson" download>Location point</a></nav><h2>Field-by-field comparison</h2><p><strong>Copied / Normalised</strong> values are in the fragment. <strong>Proposed equivalence</strong> needs agreement; only the existing same-name Registered status proposal is emitted. Other candidates are shown but omitted. Missing and source-only information stays visible here.</p><div class="scroll"><table><thead><tr><th>Decision</th><th>CAD Trust: saved value</th><th>CDOP v3: target and value</th><th>What this means</th></tr></thead><tbody>${rows.map((r) => `<tr><td><span class="tag ${r.emitted ? "yes" : ""}">${esc(r.decision)}</span><small>${r.emitted ? "Included in fragment" : "Not emitted"}</small></td><td><code>${esc(r.sourceField)}</code><br>${esc(fmt(r.sourceValue))}</td><td>${r.target ? `<code>${esc(r.target)}</code><br>${esc(fmt(r.targetValue))}<small>Field constraint: ${r.fieldValid ? "passes; meaning still requires the stated mapping rule" : "fails — not emitted"}</small>` : "— Not populated in CDOP"}</td><td>${esc(r.note)}</td></tr>`).join("")}</tbody></table></div>
<p><code>project.status[0].is_current = true</code> is derived from the snapshot’s current-status field. It applies at capture time, not necessarily today.</p>
<h2>What is still missing?</h2><div class="cards">${gaps.map(([title, body]) => `<section class="card"><strong>${esc(title)}</strong><p>${esc(body)}</p></section>`).join("")}</div>
<h2>The two JSON representations</h2><div class="json"><section><h3>CAD Trust — original captured record</h3><pre>${esc(JSON.stringify(source, null, 2))}</pre></section><section><h3>CDOP v3 — expanded partial fragment</h3><pre>${esc(JSON.stringify(fragment, null, 2))}</pre></section></div>
<details><summary>Exact Full List validation errors (${validation.errors.length})</summary><p>These are requirements of the unchanged Full List schema. They are not proof every section applies to this project; applicability and source omissions must be resolved before claiming full conformance.</p><pre>${esc(JSON.stringify(validation, null, 2))}</pre></details><p>Coordinates are retained as a separate GeoJSON point, not misrepresented as a boundary. All original fields remain in the source snapshot and mapping report.</p><footer>Source SHA-256: <code>${old.sourceSha256}</code><br>CDOP commit: <code>${pin.commit}</code><br>Prepared 7 December 2026 · No inferred global ID, registration date, validation outcome or credit block.</footer></main></html>`;
const dir = "examples/cad-trust/0.3.0/";
const outputs = {
  "cad-trust-source.json": read(sourcePath),
  "cdop-fragment.json": JSON.stringify(fragment, null, 2) + "\n",
  "mapping-report.json": JSON.stringify(report, null, 2) + "\n",
  "source-location.geojson": JSON.stringify(point, null, 2) + "\n",
  "comparison.html": html,
};
for (const outputDir of [dir, "apps/api/public/atlas/cad-trust/"]) {
  for (const [name, text] of Object.entries(outputs)) {
    const path = outputDir + name;
    if (process.argv.includes("--check")) assert.equal(read(path), text, `Stale ${path}`);
    else {
      mkdirSync(new URL(outputDir, root), { recursive: true });
      writeFileSync(new URL(path, root), text);
    }
  }
}
console.log(
  JSON.stringify({
    sourceFields: leaves(source).length,
    comparisonRows: rows.length,
    emittedMappedValues: rows.filter((r) => r.emitted).length,
    fullListValid: valid,
    validationErrors: validation.errors.length,
    outputs: Object.keys(outputs),
  }),
);
