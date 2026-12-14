// Generate the dashboard comparisons without making network requests.
import assert from "node:assert/strict";

import { compareSerials, renderSerials } from "./verra-serials.mjs";

const review = {
  "verra-1582": {
    registry: "Verra",
    method: "CDM - ACM0002",
    topic: "Who were the credits retired for?",
    registryNote:
      "The registry name matches the CDOP list. Its registry ID still needs confirmation.",
    methodNote: "CDOP lists “CDM - ACM0002”. The programme and version still need confirmation.",
  },
  "cercarbono-67": {
    registry: "Cercarbono",
    method: "CCB - M/LU-REDD+",
    topic: "Why do the report dates differ?",
    question:
      "The project page gives 31 December 2020, the last day of the period under review. The issuance page gives 21 September 2023. We need the report itself to confirm when the verifier published it.",
    registryNote:
      "CDOP lists Cercarbono as a programme. The project link opens EcoRegistry. Which organisation runs the registry for this project?",
    methodNote: "The method name begins with this code. We still need the method’s ID and version.",
  },
  "cats-p160339": {
    registry: "CATS",
    method: null,
    topic: "Which registry name should we use?",
    question:
      "CAD Trust calls it the Carbon Assets Tracking System. CDOP v3 calls it the Carbon Assets Trading System. Do they refer to the same registry? If so, which ID should we use?",
    registryNote:
      "CAD Trust says “Tracking” and CDOP says “Trading”. We need to confirm whether both names mean the same registry.",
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
    "This ID belongs to the registry. We still need a global project ID.",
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
    "We looked up the three-letter country code using the country name.",
    p.iso3,
    true,
  );
  row(
    "status",
    "project.status.0.project_status",
    proposed,
    "Both systems use the same word. We need to confirm that they mean the same thing.",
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
      "Validation checks the project design. The dashboard lacks enough detail to describe that review in full.",
    );
  row(
    "issued",
    "issuance.issuance.0.cumulative_issued_volume",
    proposed,
    "This total covers the whole project. To know the total at the time of this batch, we need to know when each batch was issued.",
  );
  for (const key of ["retired", "available"])
    row(
      key,
      null,
      kept,
      "The project total alone cannot identify individual credits. We need the serial numbers for each group.",
    );
  row(
    "sample.quantity",
    "issuance.issuance.0.batch_issued_volume",
    proposed,
    "We treated one issuance as one batch in this example. We still need to confirm how the registry groups credits and identifies each batch.",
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
      "The dashboard shows the period the verifier checked. We still need the verification ID, report and verified quantity.",
      s["period" + key],
      true,
    );
  row(
    "sample.verifier",
    null,
    kept,
    "We need an ID for the verifier and details of who issued any credentials.",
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
 <p>We compared four public project records with CDOP v3. The three projects below have issued credits. The <a href="#baseline">Asia Carbon Institute project</a> shows what we can learn from a registration alone.</p>
 <div class="projects">${projects
   .map(
     (p) => `<a class="project" href="${prefix}${p.slug}.html">
 <span class="eyebrow">${review[p.slug].registry} project ${esc(p.registryId)} in ${esc(p.country)}</span>
 <strong>${esc(p.shortName)} →</strong>
 <span class="stats">${stats(p)}</span>
 <span class="topic">${review[p.slug].topic}</span></a>`,
   )
   .join("")}</div>
 <p class="evidence">The figures above cover each whole project. On ${date} we added up ${totalRows} batches of credits across the three projects. The issued and available totals matched the dashboard for each project. Each project page follows one batch in detail.</p>
 <a href="#baseline">See the registration for ${esc(source.standard)} project ${esc(source.id)} ↓</a></section>`;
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
<header><nav aria-label="Project review"><a href="comparison.html#projects">← All projects</a><a href="#issuance">Credit batch</a>${registryTrace ? '<a href="#serials">Retirements</a><a href="#uk-reports">UK comparison</a>' : ""}<a href="#field-details">Project details</a><a href="#json">Data file</a><a href="../review.html#mapping">Walkthrough</a><a href="https://cdop.rethinkcarbon.co.uk/">CDOP home</a></nav></header>
<main><div class="eyebrow">${r.registry} project ${esc(p.registryId)} in ${esc(p.country)} · ${esc(p.status)}</div>
<h1>${esc(p.shortName)}</h1>
<p>${esc(p.name)} · <a href="${esc(p.projectUrl)}">CAD Trust project ↗</a></p>
<div class="notice"><div class="stats">${stats(p)}</div>These totals cover all ${checks.issuanceRowCount} batches shown on ${date}. Each credit represents one tonne of carbon dioxide equivalent (tCO2e).</div>
<h2 id="issuance">What happened to this batch of ${number(s.quantity)} credits?</h2>
<div class="cards"><section class="card"><h3>Credits from ${s.vintage}</h3>
<p><b>${number(checks.sampleRetired)} credits were retired</b> ${checks.retirementRowCount === 1 ? "in one entry" : "across " + checks.retirementRowCount + " entries"}. The dashboard shows ${number(s.available)} still available.</p>
<p>Retired credits have been taken out of circulation and cannot be used again.</p>
<a href="${esc(s.issuanceUrl)}">View this batch on CAD Trust ↗</a></section>
<section class="card"><h3>What period did the verifier check?</h3>
<p>${readableDate(s.periodStart)} to ${readableDate(s.periodEnd)}<br>${esc(s.verifier ?? "CAD Trust does not name the verifier")}</p>
<p><b>Report date on the project page</b><br>${readableDate(s.tableReportDate)}<br><b>Report date on the issuance page</b><br>${readableDate(s.detailReportDate)}</p></section></div>
${registryTrace ? renderSerials(registryTrace, publicReports, esc, number) : `<p class="evidence">${r.question}</p>`}
<h2 id="field-details">Which project details can we transfer from CAD Trust to CDOP?</h2>
<p>We used ${count} values from the dashboard in our example. Each passes its own CDOP check, but some matches still need confirmation. The record as a whole fails because required details are missing. We left the global project ID and serial numbers blank.${registryTrace ? " The serial numbers above came separately from Verra." : ""}</p>
${renderFields(result.rows)}
<h2 id="json">What the CDOP example contains</h2><a href="${reportFile}" download>Download the dashboard data, our comparison and the checks (JSON)</a>
<pre>${esc(JSON.stringify(result.fragment, null, 2))}</pre>
<details><summary>What’s missing from the full CDOP record? (${result.errors.length} errors)</summary><pre>${esc(JSON.stringify(result.errors, null, 2))}</pre></details>
<footer>We used the CAD Trust dashboard${registryTrace ? " and the Verra Registry" : ""}. We still need the full record from the CAD Trust API to check these matches. The projects in Atlas use separate, synthetic data. <a href="comparison.html#projects">Compare another project →</a></footer></main></html>`;
  }
  return { summary, files };
}
function readableDate(value) {
  return value
    ? new Date(value).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" })
    : "No date shown";
}
function stats(p) {
  return ["issued", "retired", "available"]
    .map((k) => `<span><b>${number(p[k])}</b>${k}</span>`)
    .join("");
}
