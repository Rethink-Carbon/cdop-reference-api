// Generate the dashboard comparisons without making network requests.
import assert from "node:assert/strict";

import { compareSerials, renderSerials } from "./verra-serials.mjs";

const review = {
  "verra-1582": {
    registry: "Verra",
    method: "CDM - ACM0002",
    topic: "Who the credits were retired for",
    registryNote:
      "The registry name matches the CDOP list. Its registry ID still needs confirmation.",
    methodNote:
      "ACM0002 has a candidate in CDOP. Confirm the programme and version before using the prefixed code.",
  },
  "cercarbono-67": {
    registry: "Cercarbono",
    method: "CCB - M/LU-REDD+",
    topic: "Verification report dates",
    question:
      "The date on the project page matches the end of the verification period. The issuance page gives a later date. When did the verifier publish the report?",
    registryNote:
      "Cercarbono appears in the programme list. The project link points to EcoRegistry. Confirm the roles before assigning a registry.",
    methodNote:
      "The code is the prefix of the displayed methodology. Confirm its version and identifier.",
  },
  "cats-p160339": {
    registry: "CATS",
    method: null,
    topic: "The registry name in CDOP",
    question:
      "CAD Trust calls it the Carbon Assets Tracking System. CDOP v3 calls it the Carbon Assets Trading System. Do they refer to the same registry? If so, which ID should we use?",
    registryNote:
      "The labels differ by Tracking and Trading. Preserve the dashboard spelling pending confirmation.",
    methodNote: "The dashboard label does not establish a CDOP methodology name or version.",
  },
};
const sum = (values) => values.reduce((a, b) => a + b, 0);
const number = (value) => value.toLocaleString("en-GB");
function reconcile(p) {
  const { sample: s, issuanceRows: rows } = p;
  assert.equal(p.unit, "tCO2e");
  for (const [v, q, a] of rows) {
    assert(
      Number.isInteger(v) && Number.isSafeInteger(q) && Number.isSafeInteger(a) && q >= a && a >= 0,
    );
  }
  assert.equal(sum(rows.map((r) => r[1])), p.issued);
  assert.equal(sum(rows.map((r) => r[2])), p.available);
  assert.equal(p.retired + p.available, p.issued);
  assert.equal(
    rows.filter(([v, q, a]) => v === s.vintage && q === s.quantity && a === s.available).length,
    1,
  );
  assert(s.retirements.every((n) => Number.isSafeInteger(n) && n > 0));
  const retired = sum(s.retirements);
  assert.equal(retired + s.available, s.quantity);
  assert(s.periodStart <= s.periodEnd);
  return {
    issuanceRowCount: rows.length,
    sampleRetired: retired,
    retirementRowCount: s.retirements.length,
  };
}

function mapProject(p, createMapping, validate) {
  const { row, set, rows, fragment } = createMapping(p);
  const r = review[p.slug];
  const s = p.sample;
  const proposed = "Proposed equivalence";
  const kept = "Retained outside CDOP";
  const copy = (key, path, note) => row(key, path, "Copied", note, undefined, true);
  copy("name", "project.project_name", "Name shown on the dashboard.");
  copy(
    "registryId",
    "project_registry_history.registrations.0.registry_project_id",
    "Local to this registry. Global project_id remains unknown.",
  );
  copy(
    "developer",
    "project_stakeholder.project_developer_name",
    "Organisation name as displayed.",
  );
  copy("country", "project.location.0.country_name", "Dashboard country.");
  row(
    "country",
    "project.location.0.country_code",
    "Normalised",
    "ISO alpha-3 lookup from the country name.",
    p.iso3,
    true,
  );
  row(
    "status",
    "project.status.0.project_status",
    proposed,
    "Same label in both vocabularies. Confirm its meaning with the registry.",
    p.status,
    true,
  );
  set("project.status.0.is_current", true);
  row("statusUpdated", null, kept, "The status update does not establish the registration date.");
  row(
    "registry",
    "registry.registry_name",
    p.registry === "Verra" ? "Copied" : "Blocked by vocabulary",
    r.registryNote,
    p.registry,
    p.registry === "Verra",
  );
  if (new URL(p.link).pathname === "/")
    row("link", null, kept, "This link opens a registry homepage.");
  else
    copy(
      "link",
      "project_registry_history.registrations.0.registry_project_link",
      "Project-specific registry link.",
    );
  row(
    "methodology",
    "methodology.details.methodology_name",
    r.method ? proposed : "Missing detail",
    r.methodNote,
    r.method ?? p.methodology,
  );
  for (const key of ["validationBody", "validationDate"])
    row(
      key,
      null,
      kept,
      "Validation and verification are separate events. A complete validation event was not established.",
    );
  row(
    "issued",
    "issuance.issuance.0.cumulative_issued_volume",
    proposed,
    "This is a project total at capture. We cannot attach it to a particular batch without an issuance chronology.",
  );
  for (const key of ["retired", "available"])
    row(key, null, kept, "Project total only. Individual credit blocks require serial ranges.");
  row(
    "sample.quantity",
    "issuance.issuance.0.batch_issued_volume",
    proposed,
    "Illustrates one dashboard issuance as a batch. Confirm the batch definition and ID.",
    s.quantity,
    true,
  );
  row(
    "sample.vintage",
    "vintage.vintage",
    "Missing detail",
    "CDOP asks for a full date. The dashboard gives only a year.",
    String(s.vintage),
  );
  row(
    "sample.available",
    null,
    kept,
    "Available balance on the CAD Trust dashboard. The dashboard gives a quantity only.",
  );
  row(
    "sample.retirements",
    null,
    kept,
    "The dashboard lists the quantities retired. We keep serial numbers from other sources separate.",
  );
  for (const key of ["tableReportDate", "detailReportDate"])
    row(
      "sample." + key,
      null,
      kept,
      "Kept separately. Neither date establishes a verification decision or when the credits were issued.",
    );
  for (const key of ["Start", "End"])
    row(
      "sample.period" + key,
      "project.verification.0.verification_reporting_period_" + key.toLowerCase(),
      proposed,
      "Displayed verification period for the sample. The event ID, report and verified quantity are still missing.",
      s["period" + key],
      true,
    );
  row(
    "sample.verifier",
    null,
    kept,
    "A displayed name cannot supply a verification body ID or credential issuer.",
  );
  assert(rows.every((r) => !r.emitted || r.fieldValid));
  assert.equal(validate(fragment), false);
  const errors = globalThis.structuredClone(validate.errors);
  assert(errors.every((e) => e.keyword === "required"));
  return { rows, fragment, fullListValid: false, errors };
}

export function buildProjectComparisons({
  observations,
  verra,
  publicReports,
  pin,
  createMapping,
  validate,
  renderFields,
  stylesheet,
  esc,
  source,
}) {
  const { projects, observedOn } = observations;
  assert.deepEqual(observations.issuanceColumns, ["vintage", "quantity", "available"]);
  assert.deepEqual(projects.map((p) => p.slug).sort(), Object.keys(review).sort());
  const date = new Date(observedOn).toLocaleDateString("en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  const totalRows = sum(projects.map((p) => p.issuanceRows.length));
  const summary = (prefix) => `<section id="projects" aria-label="Project comparison">
 <p>Choose a project to see which fields we could use in CDOP. Three projects have issued credits. The Asia Carbon Institute record only shows the registration.</p>
 <div class="projects">${projects
   .map(
     (p) => `<a class="project" href="${prefix}${p.slug}.html">
 <span class="eyebrow">${review[p.slug].registry} · ${esc(p.registryId)} · ${esc(p.country)}</span>
 <strong>${esc(p.shortName)} →</strong>
 <span class="stats">${stats(p)}</span>
 <span class="topic">${review[p.slug].topic}</span></a>`,
   )
   .join("")}</div>
 <p class="evidence">Checked ${date} · ${totalRows} issuance rows reconcile with the issued and available totals across the three projects. Each example follows one issuance to its retirement entries. Figures are in tCO2e.</p>
 <a href="#baseline">${esc(source.standard)} ${esc(source.id)} registration ↓</a></section>`;
  const files = {};
  for (const p of projects) {
    const s = p.sample,
      r = review[p.slug];
    for (const url of [p.projectUrl, s.issuanceUrl])
      assert.equal(new URL(url).origin, "https://data.climateactiondata.org");
    const checks = reconcile(p);
    const registryTrace = p.slug === "verra-1582" ? compareSerials(p, verra) : null;
    const result = mapProject(p, createMapping, validate);
    const report = {
      observedOn,
      source: observations.source,
      cdopRelease: pin.schema_version,
      cdopCommit: pin.commit,
      scope:
        "Selected dashboard observations and one proposed issuance mapping. Only the displayed fields were reviewed. is_current refers to the capture date.",
      issuanceColumns: observations.issuanceColumns,
      observations: p,
      checks,
      ...(registryTrace ? { registryTrace, publicReports } : {}),
      ...result,
    };
    const count = result.rows.filter((x) => x.emitted).length;
    const reportFile = p.slug + ".json";
    files[reportFile] = JSON.stringify(report, null, 2) + "\n";
    files[p.slug + ".html"] =
      `<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.shortName)} · CAD Trust to CDOP v3</title><link rel="icon" href="data:,"><style>${stylesheet}</style>
<header><nav aria-label="Project review"><a href="comparison.html#projects">← All projects</a><a href="#issuance">Issuance</a>${registryTrace ? '<a href="#serials">Retirements</a><a href="#uk-reports">WCC &amp; PC</a>' : ""}<a href="#field-details">Fields</a><a href="#json">JSON</a><a href="../review.html#mapping">Walkthrough</a><a href="https://cdop.rethinkcarbon.co.uk/">CDOP home</a></nav></header>
<main><div class="eyebrow">${r.registry} · ${esc(p.registryId)} · ${esc(p.country)} · ${esc(p.status)}</div>
<h1>${esc(p.shortName)}</h1>
<p>${esc(p.name)} · <a href="${esc(p.projectUrl)}">CAD Trust project ↗</a></p>
<div class="notice"><div class="stats">${stats(p)}</div>Project totals in tCO2e · ${checks.issuanceRowCount} issuance rows · Observed ${date}</div>
<h2 id="issuance">Credits from the ${s.vintage} vintage</h2>
<div class="cards"><section class="card"><h3>${number(s.quantity)} issued</h3>
<p>${checks.retirementRowCount > 1 ? s.retirements.map(number).join(" + ") + " = " : ""}<b>${number(checks.sampleRetired)} retired</b> ${checks.retirementRowCount === 1 ? "in one entry" : "across " + checks.retirementRowCount + " entries"}.</p>
<p>${number(checks.sampleRetired)} retired + ${number(s.available)} available = ${number(s.quantity)} issued.</p>
<a href="${esc(s.issuanceUrl)}">CAD Trust issuance ↗</a></section>
<section class="card"><h3>Verification evidence</h3>
<p>${s.periodStart} to ${s.periodEnd}<br>${esc(s.verifier ?? "CAD Trust does not name the verifier")}</p>
<p>Report date on project page · ${s.tableReportDate}<br>Report date on issuance page · ${s.detailReportDate ?? "Missing"}</p></section></div>
${registryTrace ? renderSerials(registryTrace, publicReports, esc, number) : `<p class="evidence">${r.question}</p>`}
<h2 id="field-details">Proposed CDOP v3 mapping</h2>
<p>${count} values pass individual field checks. <b>Full List validation fails</b> on missing fields. Proposed matches need review. The partial CDOP record only uses dashboard data. Global IDs and serial numbers remain blank.</p>
${renderFields(result.rows)}
<h2 id="json">Partial CDOP document</h2><a href="${reportFile}" download>Download observations, checks and mapping (JSON)</a>
<pre>${esc(JSON.stringify(result.fragment, null, 2))}</pre>
<details><summary>Full List validation errors (${result.errors.length})</summary><pre>${esc(JSON.stringify(result.errors, null, 2))}</pre></details>
<footer>We used the CAD Trust dashboard${registryTrace ? " and the Verra Registry" : ""}. We still need to check the mapping against a full CAD Trust API response. The demo API uses separate, synthetic data. <a href="comparison.html#projects">Compare another project →</a></footer></main></html>`;
  }
  return { summary, files };
}
function stats(p) {
  return ["issued", "retired", "available"]
    .map((k) => `<span><b>${number(p[k])}</b>${k}</span>`)
    .join("");
}
