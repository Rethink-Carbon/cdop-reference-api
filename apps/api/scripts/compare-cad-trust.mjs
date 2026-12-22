// Reproducible comparison of captured dashboard observations with the pinned CDOP v3 contract.
import { registryLink, statusNote } from "./cad-trust-fields.mjs";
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
      // A known destination with no source value has no value to test.
      if (value != null) fieldValid = ajv.compile(s)(value);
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
  "The project title begins with “Methodology” on the dashboard.",
  source.name,
  true,
);
row(
  "id",
  "project_registry_history.registrations.0.registry_project_id",
  "Copied",
  "This number identifies the project within this registry. We still need a global ID.",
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
  statusNote,
  source.status,
  true,
);
set("project.status.0.is_current", true);
row(
  "statusDate",
  null,
  "Retained outside CDOP",
  "This date belongs to the project status. CDOP has no date field for that status. The registration date is still unknown.",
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
  "Andhra Pradesh is a state in India. CDOP has a separate field for wider geographical regions.",
  source.location.region,
  true,
);
row(
  "link",
  registryLink(source.link).target,
  "Copied",
  "This link opens the project page in the registry.",
  source.link,
  true,
);
row(
  "link",
  "project.current_registry_project_link",
  "Copied",
  "CDOP also keeps a link to the project’s current registry page.",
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
  "Blocked by vocabulary",
  "“Other” is absent from the methodology_name list. The dashboard gives no version for methodology_version.details.version_label.",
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
row("description", null, "Missing source value", "The dashboard gives a title but no description.");
row("type", null, "Missing source value", "The source says NULL, so the project type is missing.");
row("tags", null, "Missing source value", "No tags were supplied.");
row(
  "coveredByNdc",
  null,
  "Unresolved meaning",
  "“Unknown” leaves the question open. It tells us nothing about Article 6 authorisation or whether the country has adjusted its carbon accounts.",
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
  "vvb.name",
  "Missing source value",
  "The source says NULL. We have no validator name or VVB ID to link to a validation event.",
  null,
);
row(
  "validation.date",
  "project.validation.0.validation_date",
  "Unresolved meaning",
  "The UTC date fits the field. The timestamp nearly matches the status update and lacks a linked validator or event ID. We held it back until its meaning is clear.",
  source.validation.date.slice(0, 10),
);
row(
  "validation.verifications",
  "project.verification",
  "No records supplied",
  "The source has no verification events. We left the CDOP verification array out.",
  null,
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
  "The dashboard gives the unit of measurement but no credit or verification record to attach it to.",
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
    "Which ID stays with the project?",
    "The registry and CAD Trust each give the project an ID. We still need to confirm which ID, if either, would follow the project to a new registry.",
  ],
  [
    "Which registry and programme apply?",
    "CDOP lists Asia Carbon Institute as a programme. Its registry list omits that name. We need the two IDs and confirmation of what CAD Trust means by “standard”.",
  ],
  [
    "When did the project register?",
    "The dashboard shows when the status changed. We still need the registration date, earlier registrations and the registry’s definition of “Registered”.",
  ],
  [
    "Which method did the project use?",
    "The record says “Other”. We need the method’s name, ID and version history, plus a description of the activity and how it reduces or removes emissions.",
  ],
  [
    "Project boundary",
    "We need a file showing the project boundary, where it came from and when it applies. The supplied coordinates only give us a point.",
  ],
  [
    "What did the auditors check?",
    "We need the assessment of whether the project would have gone ahead without carbon finance. We also need any validation and verification reports and the names of the organisations involved.",
  ],
  [
    "Which credit and financial records apply?",
    "The dashboard shows zero credits. We still need to establish which estimates, agreements and other benefits apply at registration, and when credit serial numbers and vintage years become available.",
  ],
  [
    "Did the observer find this registration?",
    "The public v2 observer returned an unrelated CDM project with the same local ID. We kept the dashboard registration separate.",
  ],
];
const report = {
  mappingVersion: "0.3.0",
  sourceCapturedOn: "2026-11-24",
  reviewedOn: "2026-12-15",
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
    "Project ID in the registry",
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
    "Crediting programme",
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
<text x="30" y="42" font-size="18" font-weight="bold" fill="#176b68">How eight project details compare</text>
<text x="30" y="85" font-size="28" font-weight="bold" fill="#17373b">CAD Trust</text><text x="750" y="85" font-size="28" font-weight="bold" fill="#17373b">CDOP v3</text>
<text x="30" y="111" font-size="16" fill="#516368">Saved on 24 November 2026</text><text x="750" y="111" font-size="16" fill="#516368">Our proposed matches</text>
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
          : "We need the outline of the project area"
        : field === "location.country"
          ? `${source.location.country} → ${row.targetValue}`
          : fmt(row.targetValue);
    const footnote =
      state === "mapped"
        ? field === "id"
          ? "This ID only applies in the registry"
          : "Used in our CDOP example"
        : state === "proposed"
          ? row.emitted
            ? "We used “Registered” pending confirmation"
            : "We still need the programme ID"
          : field === "standard"
            ? "CDOP does not list this registry"
            : "We saved the point separately";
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
${svgText(["Global project ID · registry and program IDs · actual registration date", "Methodology and version · project boundary · assessment and audit evidence", "We need to know which ID would follow the project if it changed registries."], 50, 1399, 18)}
</svg>`;

// Keep the published field names available without requiring readers to decode JSON paths.
const labels = {
  name: "Project name",
  id: "Project ID in the registry",
  registryId: "Project ID in the registry",
  warehouseProjectId: "CAD Trust record ID",
  status: "Project status",
  statusDate: "Status date",
  statusUpdated: "Status last updated",
  developer: "Developer",
  country: "Country",
  "location.country": "Country",
  "location.region": "State or region",
  "location.geoCoordinates": "Location",
  link: "Registry link",
  standard: "Standard",
  registry: "Registry",
  methodology: "Methodology",
  sector: "Sector",
  description: "Project description",
  type: "Project type",
  tags: "Tags",
  coveredByNdc: "Covered by the national climate target",
  coBenefits: "Other benefits",
  "validation.body": "Validation organisation",
  "validation.date": "Validation date",
  "validation.verifications": "Verification records",
  validationBody: "Validation organisation",
  validationDate: "Validation date",
  "units.estimated": "Estimated credits",
  "units.issued": "Credits issued",
  "units.retired": "Credits retired",
  "units.available": "Credits available",
  "units.unitMetric": "Unit of measurement",
  issuances: "Batches of credits issued",
  documents: "Documents",
  watchlists: "Watchlists",
  issued: "Total issued",
  retired: "Total retired",
  available: "Total available",
  "sample.quantity": "Credits in this batch",
  "sample.vintage": "Vintage year",
  "sample.available": "Still available in this batch",
  "sample.retirements": "Quantities retired from this batch",
  "sample.tableReportDate": "Report date on project page",
  "sample.detailReportDate": "Report date on issuance page",
  "sample.periodStart": "Start of verification period",
  "sample.periodEnd": "End of verification period",
  "sample.verifier": "Verifier",
};
const destinations = {
  project_name: "Project name",
  registry_project_id: "Project ID in the registry",
  project_status: "Project status",
  project_developer_name: "Developer",
  country_name: "Country",
  country_code: "Country code",
  country_subdivision_name: "State or region",
  registry_project_link: "Link for this registration",
  current_registry_project_link: "Current project link",
  crediting_program_name: "Crediting programme",
  registry_name: "Registry name",
  registry_website: "Registry website",
  methodology_code: "Methodology code",
  verification: "Verification events",
  validation_date: "Validation date",
  "vvb.name": "Validation or verification body (VVB) name",
  vvb_type: "VVB role",
  methodology_name: "Methodology",
  project_sector: "Project sector",
  cumulative_issued_volume: "Total issued up to this batch",
  batch_issued_volume: "Credits issued in this batch",
  vintage: "Vintage date",
  verification_reporting_period_start: "Start of verification period",
  verification_reporting_period_end: "End of verification period",
};
const decisions = {
  Copied: "Copied",
  Normalised: "Reformatted",
  "Retained outside CDOP": "Kept separately",
  "Proposed equivalence": "Possible match",
  "Blocked by vocabulary": "Name not listed",
  "Missing detail": "More detail needed",
  "Missing source value": "Blank on dashboard",
  "Unresolved meaning": "Meaning unclear",
  "No records supplied": "No entries",
};
function displayValue(value) {
  if (value === null || value === "NULL") return "Not supplied";
  if (Array.isArray(value)) return value.length ? value.map(displayValue).join(", ") : "No entries";
  if (typeof value === "number") return value.toLocaleString("en-GB");
  return esc(fmt(value));
}
function fieldRow(r) {
  const possible = r.decision === "Proposed equivalence";
  const destination =
    r.target && (destinations[r.target] ?? destinations[r.target.split(".").at(-1)]);
  assert(
    labels[r.sourceField] && decisions[r.decision] && (!r.target || destination),
    r.sourceField,
  );
  const sourceValue =
    r.sourceField === "location.geoCoordinates"
      ? `${coords.latitude}, ${coords.longitude}`
      : r.sourceField === "sample.vintage"
        ? esc(r.sourceValue)
        : displayValue(r.sourceValue);
  const check =
    r.fieldValid === null
      ? "No source value to check"
      : r.fieldValid
        ? "Passes this field’s check"
        : "Fails this field’s check";
  return `<tr class="${r.emitted ? "included" : "excluded"}${possible ? " proposed" : ""}">
<td><span class="tag ${r.emitted ? "yes" : ""}">${decisions[r.decision]}</span><small>${r.emitted ? "Used in our example" : "Left out"}</small></td>
<td><b>${labels[r.sourceField]}</b><br>${sourceValue}</td>
<td>${r.target ? `<b>${destination}</b>${r.targetValue == null ? "" : `<br>${displayValue(r.targetValue)}`}<small>${check}</small>` : "No value added"}</td>
<td>${esc(r.note)}<details><summary>Field names</summary>CAD Trust<br><code>${esc(r.sourceField)}</code>${r.target ? `<br>CDOP<br><code>${esc(r.target)}</code>` : ""}</details></td></tr>`;
}
function renderFields(rows) {
  const included = rows.filter((r) => r.emitted).length;
  const proposed = rows.filter((r) => r.decision === "Proposed equivalence").length;
  return `<p>Some possible matches are in our example and others are left out. Open “Field names” to see the technical names in each system.</p>
<fieldset><legend>Show rows</legend>
<label><input type="radio" name="filter" checked>All (${rows.length})</label>
<label><input type="radio" name="filter" id="included">Used in our example (${included})</label>
<label><input type="radio" name="filter" id="proposed">Possible matches (${proposed})</label>
<label><input type="radio" name="filter" id="excluded">Left out (${rows.length - included})</label>
</fieldset>
<div class="scroll" tabindex="0" role="region" aria-label="Project details compared"><table><thead><tr><th>Our assessment</th><th>What CAD Trust shows</th><th>Where it could go in CDOP</th><th>Why</th></tr></thead><tbody>${rows.map(fieldRow).join("")}</tbody></table></div>
`;
}
const included = rows.filter((r) => r.emitted).length;
const stylesheet = read("apps/api/scripts/comparison.css");
const extra = buildProjectComparisons({
  observer: JSON.parse(read("examples/cad-trust/0.5.0/observer.json")),
  monitoring: JSON.parse(read("examples/cad-trust/0.4.0/verra-1582-monitoring.json")),
  ghanaReports: JSON.parse(read("examples/cad-trust/0.4.0/ghana-reports.json")),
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
<header><nav aria-label="Comparison"><a href="${reviewPath}#mapping">← V3 walkthrough</a><a href="#projects">Projects</a><a href="#baseline">Asia Carbon Institute</a><a href="#map">Diagram</a><a href="#field-details">Project details</a><a href="#gaps">What’s missing</a><a href="#json">Data files</a><a href="https://cdop.rethinkcarbon.co.uk/">CDOP home</a></nav></header>
<main><div class="eyebrow">Rethink Carbon · CAD Trust comparison</div>
<h1>How do CAD Trust projects fit CDOP v3?</h1>${reviewPath === "../review.html" ? '<div class="notice"><a href="projects.html">Compare 12 public projects with CDOP v3 →</a><br><a href="v2.html#demo">See all four v2 demo mappings →</a><br><a href="v2.html#uk">Explore both UK codes →</a><br>The original dashboard comparison follows below.</div>' : ""}
${extra.summary(reviewPath === "../review.html" ? "" : "../../../apps/api/public/atlas/cad-trust/")}
<h2 id="baseline">Asia Carbon Institute project 1 in India</h2>
<p><strong>${esc(source.name)}</strong><br>${esc(source.developer)}, ${esc(source.location.region)}, ${esc(source.location.country)}</p>
<div class="notice"><strong>We could use ${included} values in CDOP, including the project name, developer and location.</strong><br>The saved record lacks details needed to complete CDOP, including a global project ID and the registration date. <a href="#gaps">See what’s missing</a>.</div>
<h2 id="map">What can we tell from the project record?</h2><p>For example, the country name gives us the country code. A point on the map tells us where the project is, but we still need its boundary. The diagram shows eight examples.</p><div class="map-key"><span>🟢 Copied or reformatted</span><span>🟠 Needs checking</span><span>🔴 Cannot map yet</span></div><div class="map-scroll" role="region" tabindex="0" aria-label="Visual map of eight fields"><img class="visual-map" src="mapping.svg" alt="Visual mapping of eight key fields from CAD Trust to CDOP v3. Project name, developer, country and local registry ID map across. Status and program need confirmation. The registry name is not in the CDOP list, and the project boundary is missing." width="1200" height="1515"></div><p><a href="mapping.svg" download>Download the diagram (SVG)</a> · <a href="#field-details">Compare all ${leaves(source).length} fields</a></p>
<div class="cards"><section class="card"><h2>Where the data came from</h2><p>We saved this project from the CAD Trust dashboard on 24 November 2026. The figures here reflect that date. The live record may have changed.</p><a href="https://data.climateactiondata.org/project?id=${source.warehouseProjectId}">Open the project on CAD Trust ↗</a></section><section class="card"><h2>Why the full record fails</h2><p>Each value we used passes its own check. The complete CDOP record, called the “Full List”, needs more information than the dashboard provides. We chose how to match the fields. The registry has not published this mapping.</p><a href="https://github.com/Carbon-Data-Open-Protocol/Carbon-Data-Open-Protocol/tree/${pin.commit}/json_schema">See the CDOP v3 rules ↗</a></section></div>
<nav aria-label="Download comparison data"><a href="cad-trust-source.json" download>CAD Trust record (JSON)</a> <a href="cdop-fragment.json" download>Our CDOP example (JSON)</a> <a href="mapping-report.json" download>Comparison report (JSON)</a> <a href="source-location.geojson" download>Project location (GeoJSON)</a></nav><section id="field-details"><h2>Which project details can we transfer from CAD Trust to CDOP?</h2>
<p>We checked all ${leaves(source).length} fields in the Asia Carbon Institute record, including blank ones. There are ${rows.length} rows below because one field can fill more than one place in CDOP. For example, “India” gives us both the country name and the code “IND”.</p>
<p>We used “Registered” in the example. We still need to confirm that both systems mean the same thing by it.</p>${renderFields(rows)}
<p>We marked the project’s status as current on 24 November 2026, the date we saved the record.</p>
</section><h2 id="gaps">What else do we need for this project?</h2><div class="cards">${gaps.map(([title, body]) => `<section class="card"><strong>${esc(title)}</strong><p>${esc(body)}</p></section>`).join("")}</div>
<h2 id="json">Compare the original data with our CDOP example</h2><div class="json"><section><h3>Saved CAD Trust record</h3><pre>${esc(JSON.stringify(source, null, 2))}</pre></section><section><h3>Our partial CDOP v3 record</h3><pre>${esc(JSON.stringify(fragment, null, 2))}</pre></section></div>
<details><summary>Why the record failed (${validation.errors.length} checks)</summary><p>CDOP requires the information listed below. Some of it may only become available once a project has issued credits.</p><pre>${esc(JSON.stringify(validation, null, 2))}</pre></details><p>The coordinates are saved separately as a GeoJSON point. They do not describe the project boundary. The source file and mapping report contain all the original fields.</p><footer><details><summary>Source file and schema versions</summary>File checksum (SHA-256) <code>${old.sourceSha256}</code><br>CDOP revision <code>${pin.commit}</code><br>We compared the data on 7 December 2026 and reviewed the mappings on 15 December 2026. We have not filled in a global ID, registration date, validation result or credit block where the source did not provide one.</details></footer></main></html>`;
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
