// Reproducible comparison of captured dashboard observations with the pinned CDOP v3 contract.
import { buildProjectComparisons } from "./cad-trust-projects.mjs";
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
function nodeAt(path) {
  return path
    .split(".")
    .reduce((s, k) => (/^\d+$/.test(k) ? s?.items : s?.properties?.[k]), schema);
}
function createMapping(source) {
  const rows = [];
  const fragment = {};
  const valueAt = (p) => p.split(".").reduce((v, k) => v?.[k], source);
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
  return { rows, fragment, row, set };
}
const { rows, fragment, row, set } = createMapping(source);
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
  "This identifies the record in CAD Trust. We have not confirmed that it can also serve as the global CDOP project ID.",
);
row(
  "status",
  "project.status.0.project_status",
  "Proposed equivalence",
  "Both use the word Registered. We still need to check that it means the same thing in each system.",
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
  "The source gives a name but no contact details, organisation ID or address.",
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
  "We looked up the ISO country code IND for India. The source only supplies the country name.",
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
  "Asia Carbon Institute is in the CDOP program list. We need to check that the dashboard’s standard means the issuing program. The program ID is also missing.",
  source.standard,
  false,
);
row(
  "standard",
  "registry.registry_name",
  "Blocked by vocabulary",
  "Asia Carbon Institute is not in the CDOP registry list, so we have left this field empty.",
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
  "D35 looks like a possible match, but we need to check the classification. The activity and mitigation type are also missing.",
  "D35 - Electricity, gas, steam and air conditioning supply",
  false,
);
row(
  "description",
  null,
  "Missing source value",
  "No description was supplied. We have left it blank rather than writing one from the title.",
);
row("type", null, "Missing source value", "The source says NULL, so the project type is missing.");
row("tags", null, "Missing source value", "No tags were supplied.");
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
  "We saved the coordinates as a GeoJSON point. CDOP requires a Polygon or MultiPolygon here. The point does not show the project boundary or area.",
);
row(
  "coBenefits",
  null,
  "No records supplied",
  "The saved record has no co-benefit entries. We do not know whether any are recorded elsewhere.",
);
row(
  "validation.body",
  null,
  "Missing source value",
  "The source says NULL, so we do not know which organisation carried out validation.",
);
row(
  "validation.date",
  null,
  "Unresolved meaning",
  "There is a date, but no validation organisation, event ID, report or result. The date alone does not tell us whether validation was completed.",
);
row(
  "validation.verifications",
  null,
  "No records supplied",
  "No verification events or credentials were supplied.",
);
for (const key of ["estimated", "issued", "retired", "available"])
  row(
    "units." + key,
    null,
    "Retained outside CDOP",
    "The dashboard reports a total of 0. It gives no individual records for quantities, serial numbers, vintages or estimates, so we have kept the total in the source file.",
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
      ? "No watchlist records were supplied. The empty list is kept in the source file."
      : "The saved record has no entries here. There may be records elsewhere.",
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
    "We need an agreed global project ID to link the CDOP records. We cannot assume either ID in the source is suitable.",
  ],
  [
    "Registry and program",
    "We need the registry and crediting program IDs, and confirmation that the source standard refers to the crediting program. Asia Carbon Institute also needs to be added to the CDOP registry list.",
  ],
  [
    "Dates and history",
    "We need the registration date and history, and confirmation of what Registered means in the source. The date we saved the record and the status date do not tell us when the project was registered.",
  ],
  [
    "Project and methodology",
    "We need a project description, the activity and mitigation type, and the methodology ID, name, version and history.",
  ],
  [
    "Project boundary",
    "We need a file showing the project boundary, where it came from and when it applies. The supplied coordinates only give us a point.",
  ],
  [
    "Assessment and audit evidence",
    "We need the additionality assessment and any validation or verification records, including the organisations involved and their reports.",
  ],
  [
    "Credits and finance",
    "We need any estimates, credit issuances, unit blocks, vintages, co-benefits and agreements that apply. Empty lists and zero counts do not give us enough information to create these records.",
  ],
  [
    "CAD Trust API version",
    "The record came from the dashboard’s /api/v1 endpoint. We still need to check it against the CAD Trust v2 API before treating this as a full comparison of the standards.",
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
// Visual summary uses the same mapping rows as the detailed comparison.
const visualRows = [
  ["name", "project.project_name", "Project name", "Project name", "Copied", "mapped"],
  [
    "developer",
    "project_stakeholder.project_developer_name",
    "Developer",
    "Developer name",
    "Copied",
    "mapped",
  ],
  [
    "location.country",
    "project.location.0.country_code",
    "Country",
    "Country + ISO code",
    "Reformatted",
    "mapped",
  ],
  [
    "id",
    "project_registry_history.registrations.0.registry_project_id",
    "Registry project ID",
    "Registry-local ID",
    "Copied",
    "mapped",
  ],
  [
    "status",
    "project.status.0.project_status",
    "Current status",
    "Project status",
    "Proposed match",
    "proposed",
  ],
  [
    "standard",
    "crediting_program.crediting_program.0.crediting_program_name",
    "Standard",
    "Crediting program",
    "Needs checking",
    "proposed",
  ],
  [
    "standard",
    "registry.registry_name",
    "Possible registry name",
    "CDOP registry list",
    "Blocked",
    "blocked",
  ],
  [
    "location.geoCoordinates",
    null,
    "Location coordinates",
    "Project boundary",
    "Boundary missing",
    "blocked",
  ],
];
const wrap = (text, max = 48) => {
  const lines = [""];
  for (const word of String(text).split(/\s+/)) {
    const last = lines.length - 1;
    if (lines[last].length && lines[last].length + word.length + 1 > max) lines.push(word);
    else lines[last] += (lines[last] ? " " : "") + word;
  }
  return lines;
};
const svgText = (lines, x, y, size = 18, fill = "#17373b") =>
  `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}">${lines.map((line, i) => `<tspan x="${x}" dy="${i ? 22 : 0}">${esc(line)}</tspan>`).join("")}</text>`;
const mapSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1515" role="img" aria-labelledby="map-title map-desc" font-family="Arial, sans-serif">
<title id="map-title">CAD Trust project fields mapped to CDOP v3</title><desc id="map-desc">Green arrows show copied or reformatted values. Amber dashed arrows show matches we need to check. Red lines show where information is missing or cannot be mapped. The registry ID is not the global project ID. The mapping uses data saved on 24 November 2026 and is incomplete.</desc>
<rect width="1200" height="1515" rx="16" fill="#f2f6f5"/>
<text x="30" y="42" font-size="18" font-weight="bold" fill="#176b68">Where the project fields fit</text>
<text x="30" y="85" font-size="28" font-weight="bold" fill="#17373b">CAD Trust</text><text x="750" y="85" font-size="28" font-weight="bold" fill="#17373b">CDOP v3</text>
<text x="30" y="111" font-size="16" fill="#516368">Saved on 24 November 2026</text><text x="750" y="111" font-size="16" fill="#516368">Our mapping so far</text>
${visualRows
  .map(([field, target, leftLabel, rightLabel, action, state], i) => {
    const row = rows.find((r) => r.sourceField === field && r.target === target);
    assert(row, field);
    const y = 138 + i * 148,
      mid = y + 68;
    const color = state === "mapped" ? "#176c50" : state === "proposed" ? "#936009" : "#a13838";
    const tint = state === "mapped" ? "#e5f4ed" : state === "proposed" ? "#fff2d5" : "#fbeaea";
    const leftValue =
      field === "location.geoCoordinates"
        ? `${coords.latitude}, ${coords.longitude}`
        : fmt(row.sourceValue);
    const rightValue =
      state === "blocked"
        ? field === "standard"
          ? "Asia Carbon Institute is not in the registry list"
          : "A point is not a boundary polygon"
        : field === "location.country"
          ? `${source.location.country} → ${row.targetValue}`
          : fmt(row.targetValue);
    const footnote =
      state === "mapped"
        ? field === "id"
          ? "Copied; global project ID still missing"
          : "Included in the CDOP JSON"
        : state === "proposed"
          ? row.emitted
            ? "Included for review; check what Registered means"
            : "Not included; program ID is missing"
          : field === "standard"
            ? "Not included; CDOP needs to add this registry"
            : "Point saved separately; boundary is missing";
    return `<g><rect x="30" y="${y}" width="420" height="134" rx="10" fill="white" stroke="#cbdad6"/>
${svgText([leftLabel.toUpperCase()], 48, y + 24, 13, "#516368")}${svgText(wrap(leftValue, 46), 48, y + 48, 17)}
<line x1="468" y1="${mid}" x2="726" y2="${mid}" stroke="${color}" stroke-width="3" ${state === "mapped" ? "" : 'stroke-dasharray="7 6"'}/>
${state === "blocked" ? `<line x1="726" y1="${mid - 10}" x2="726" y2="${mid + 10}" stroke="${color}" stroke-width="4"/>` : `<path d="M 715 ${mid - 7} L 727 ${mid} L 715 ${mid + 7}" fill="none" stroke="${color}" stroke-width="3"/>`}
<text x="596" y="${mid - 14}" text-anchor="middle" font-size="16" font-weight="bold" fill="${color}">${action}</text>
<rect x="750" y="${y}" width="420" height="134" rx="10" fill="${tint}" stroke="${color}"/>
${svgText([rightLabel.toUpperCase()], 768, y + 24, 13, color)}${svgText(wrap(rightValue, 46), 768, y + 48, 17)}${svgText([footnote], 768, y + 122, 12, color)}</g>`;
  })
  .join("")}
<rect x="30" y="1338" width="1140" height="140" rx="10" fill="#fff" stroke="#a13838" stroke-dasharray="6 5"/>
<text x="50" y="1368" font-size="19" font-weight="bold" fill="#a13838">Still needed for a complete CDOP record</text>
${svgText(["Global project ID · registry and program IDs · actual registration date", "Methodology and version · project boundary · assessment and audit evidence", "The CAD Trust warehouse ID and registry ID 1 do not establish a global CDOP ID."], 50, 1399, 18)}
</svg>`;

function renderFields(rows) {
  const included = rows.filter((r) => r.emitted).length;
  const proposed = rows.filter((r) => r.decision === "Proposed equivalence").length;
  return `<fieldset><legend>Filter mapping decisions</legend>
<label><input type="radio" name="filter" checked>All rows (${rows.length})</label>
<label><input type="radio" name="filter" id="included">In JSON (${included})</label>
<label><input type="radio" name="filter" id="proposed">Needs checking (${proposed})</label>
<label><input type="radio" name="filter" id="excluded">Outside JSON (${rows.length - included})</label>
</fieldset>
<div class="scroll" tabindex="0" role="region" aria-label="Mapping decisions"><table><thead><tr><th>Decision</th><th>CAD Trust: saved value</th><th>CDOP v3: target and value</th><th>What this means</th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.emitted ? "included" : "excluded"}${r.decision === "Proposed equivalence" ? " proposed" : ""}"><td><span class="tag ${r.emitted ? "yes" : ""}">${esc(r.decision)}</span><small>${r.emitted ? "Included in CDOP JSON" : "Not included"}</small></td><td><code>${esc(r.sourceField)}</code><br>${esc(fmt(r.sourceValue))}</td><td>${r.target ? `<code>${esc(r.target)}</code><br>${esc(fmt(r.targetValue))}<small>CDOP field check: ${r.fieldValid ? "passes; see the mapping note" : "fails; not included"}</small>` : "Not included in CDOP"}</td><td>${esc(r.note)}</td></tr>`).join("")}</tbody></table></div>
`;
}
const included = rows.filter((r) => r.emitted).length;
const stylesheet = read("apps/api/scripts/comparison.css");
const extra = buildProjectComparisons({
  publicReports: JSON.parse(read("examples/cad-trust/0.4.0/public-reports.json")),
  verra: JSON.parse(read("examples/cad-trust/0.4.0/verra-1582.json")),
  observations: JSON.parse(read("examples/cad-trust/0.4.0/observations.json")),
  pin,
  createMapping,
  validate,
  renderFields,
  stylesheet,
  esc,
  source,
});
// Both standalone copies embed the stylesheet and use native controls so they also work from disk.
const html = (
  reviewPath,
) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CAD Trust project data mapped to CDOP v3</title><link rel="icon" href="data:,">
<style>${stylesheet}</style>
<header><nav aria-label="Comparison"><a href="${reviewPath}#mapping">← V3 walkthrough</a><a href="#projects">Projects</a><a href="#baseline">ACI 1</a><a href="#map">Map</a><a href="#field-details">Fields</a><a href="#gaps">Gaps</a><a href="#json">JSON</a><a href="https://cdop.rethinkcarbon.co.uk/">CDOP home</a></nav></header>
<main><div class="eyebrow">Rethink Carbon · CAD Trust comparison</div>
<h1>CAD Trust project records in CDOP v3</h1>
${extra.summary(reviewPath === "../review.html" ? "" : "../../../apps/api/public/atlas/cad-trust/")}
<h2 id="baseline">Asia Carbon Institute · Project 1</h2>
<p><strong>${esc(source.name)}</strong><br>Registry project ID ${esc(source.id)} · ${esc(source.standard)} · ${esc(source.location.country)}</p>
<div class="notice"><strong>${leaves(source).length} source fields · ${included} mapped values · Full List validation fails</strong><br>We used a real CAD Trust dashboard record saved on 24 November 2026. We’ve proposed how the fields could fit CDOP. The registry has not published this mapping. The snapshot does not update automatically.</div>
<h2 id="map">Where each field goes in CDOP</h2><p>The arrows show where each CAD Trust value goes in CDOP. Dashed arrows show matches we need to check. Lines without an arrow show where we could not make a match.</p><div class="map-key"><span>🟢 Copied or reformatted</span><span>🟠 Needs checking</span><span>🔴 Cannot map yet</span></div><div class="map-scroll" role="region" tabindex="0" aria-label="Visual map of eight fields"><img class="visual-map" src="mapping.svg" alt="Visual mapping of eight key fields from CAD Trust to CDOP v3. Project name, developer, country and local registry ID map across. Status and program need confirmation. The registry name is not in the CDOP list, and the project boundary is missing." width="1200" height="1515"></div><p><a href="mapping.svg" download>Download the visual map (SVG)</a> · <a href="#field-details">See every field and its exact CDOP path</a></p>
<div class="cards"><section class="card"><h2>Saved CAD Trust record</h2><p>We saved this record from the dashboard’s /api/v1 endpoint. All ${leaves(source).length} fields are shown below, including those with no data.</p><a href="https://data.climateactiondata.org/project?id=${source.warehouseProjectId}">Source project page</a></section><section class="card"><h2>Our CDOP v3 mapping</h2><p>We mapped ${included} values and marked the saved status as current at the time it was captured. These values pass the individual CDOP field checks. <strong>Full List validation fails</strong> because required information is missing.</p><a href="https://github.com/Carbon-Data-Open-Protocol/Carbon-Data-Open-Protocol/tree/${pin.commit}/json_schema">CDOP v3 schemas used for this check</a></section></div>
<nav aria-label="Download comparison data"><a href="cad-trust-source.json" download>CAD Trust source JSON</a> <a href="cdop-fragment.json" download>CDOP v3 JSON</a> <a href="mapping-report.json" download>Full mapping report</a> <a href="source-location.geojson" download>Location point</a></nav><section id="field-details"><h2>ACI 1 · All ${leaves(source).length} source fields</h2>
<p>A source field can have several targets. Each row shows one decision. The proposed matches overlap with the other filters.</p><p>The CDOP JSON includes the values marked <strong>Copied</strong> or <strong>Normalised</strong>. Normalised means we changed the format, such as looking up a country code. A <strong>Proposed equivalence</strong> is a match that still needs checking. Of those proposed matches, only Registered is included in the JSON. The table also shows values we could not map and fields with no data.</p>${renderFields(rows)}
<p><code>project.status[0].is_current = true</code> comes from the status in the saved record. It describes the status on 24 November 2026, which may have changed since then.</p>
</section><h2 id="gaps">Information missing from the ACI record</h2><div class="cards">${gaps.map(([title, body]) => `<section class="card"><strong>${esc(title)}</strong><p>${esc(body)}</p></section>`).join("")}</div>
<h2 id="json">Compare the JSON files</h2><div class="json"><section><h3>Saved CAD Trust record</h3><pre>${esc(JSON.stringify(source, null, 2))}</pre></section><section><h3>Proposed CDOP v3 record</h3><pre>${esc(JSON.stringify(fragment, null, 2))}</pre></section></div>
<details><summary>Full List validation errors (${validation.errors.length})</summary><p>The published Full List schema requires the fields listed here. We still need to check which sections apply to this project and get the missing information before this record can pass validation.</p><pre>${esc(JSON.stringify(validation, null, 2))}</pre></details><p>The coordinates are saved separately as a GeoJSON point. They do not describe the project boundary. The source file and mapping report contain all the original fields.</p><footer>Source SHA-256: <code>${old.sourceSha256}</code><br>CDOP commit: <code>${pin.commit}</code><br>Mapping prepared 7 December 2026 · Wording updated 14 December 2026. We have not filled in a global ID, registration date, validation result or credit block where the source did not provide one.</footer></main></html>`;
const dir = "examples/cad-trust/0.3.0/";
const outputs = {
  "mapping.svg": mapSvg,
  "cad-trust-source.json": read(sourcePath),
  "cdop-fragment.json": JSON.stringify(fragment, null, 2) + "\n",
  "mapping-report.json": JSON.stringify(report, null, 2) + "\n",
  "source-location.geojson": JSON.stringify(point, null, 2) + "\n",
};
for (const outputDir of [dir, "apps/api/public/atlas/cad-trust/"]) {
  const reviewPath =
    outputDir === dir ? "../../../apps/api/public/atlas/review.html" : "../review.html";
  const files = {
    ...outputs,
    "comparison.html": html(reviewPath),
    ...(outputDir === dir ? {} : extra.files),
  };
  for (const [name, text] of Object.entries(files)) {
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
    outputs: [...Object.keys(outputs), "comparison.html", ...Object.keys(extra.files)],
  }),
);
