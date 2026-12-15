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
    topic: "What did the verifier confirm?",
    registryNote:
      "“Tracking” is correct. CDOP v3.0.0 lists “Trading” in error. We kept the source spelling and left the name out pending correction.",
    methodNote:
      "“CATS - FCPF” is absent from the CDOP v3.0.0 methodology_name list. This check is independent of the registry spelling. The dashboard gives no version for methodology_version.details.version_label.",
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

function mapProject(p, createMapping, validate, evidence) {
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
    copy(
      "link",
      "registry.registry_website",
      "This is the registry homepage. The registry_project_link field needs a page for this specific project.",
    );
  else
    copy(
      "link",
      "project_registry_history.registrations.0.registry_project_link",
      "Project-specific registry link.",
    );
  row(
    "methodology",
    "methodology.details.methodology_name",
    r.method ? proposed : "Blocked by vocabulary",
    r.methodNote,
    r.method ?? p.methodology,
  );
  const missing = "Missing source value";
  // The Full List has a single VVB object. Never merge different organisations into it.
  if (p.validationBody && s.verifier) assert.equal(p.validationBody, s.verifier);
  row(
    "validationBody",
    "vvb.name",
    p.validationBody ? "Copied" : missing,
    p.validationBody
      ? "The validator’s name is available. Linking it to a validation event requires its VVB ID."
      : "The dashboard names no validator. We left validation_vvb_id empty and did not assume the verifier also validated the project.",
    p.validationBody,
    Boolean(p.validationBody),
  );
  row(
    "validationDate",
    "project.validation.0.validation_date",
    p.validationDate ? proposed : missing,
    p.validationDate
      ? "We need to confirm which validation event this date refers to."
      : "The dashboard gives no validation date. We left it blank.",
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
      evidence ? "Copied" : proposed,
      evidence
        ? "The FCPF report confirms this reporting period. CDOP also has verification_id, verification_report_url and verified_quantity. The dashboard sample lacks those values."
        : "The date fits CDOP’s reporting period. The dashboard sample lacks values for verification_id, verification_report_url and verified_quantity. The issued quantity alone cannot establish the verified amount.",
      s["period" + key],
      true,
    );
  row(
    "sample.verifier",
    "vvb.name",
    s.verifier ? "Copied" : missing,
    s.verifier
      ? "We can record the verifier’s name and role. We need vvb_id to link the organisation through verification_vvb_id. The credential issuer is a separate field."
      : "The dashboard names no verifier. We did not infer one from the validator.",
    s.verifier,
    Boolean(s.verifier),
  );
  const roles = [];
  if (p.validationBody) roles.push("Validation body");
  if (s.verifier) roles.push("Verification body");
  if (roles.length)
    row(
      s.verifier ? "sample.verifier" : "validationBody",
      "vvb.vvb_type",
      "Normalised",
      "The roles come from the dashboard fields that name this organisation.",
      roles,
      true,
    );
  assert(rows.every((r) => !r.emitted || r.fieldValid));
  assert.equal(validate(fragment), false);
  const errors = globalThis.structuredClone(validate.errors);
  assert(errors.every((e) => e.keyword === "required"));
  return { rows, fragment, fullListValid: false, errors };
}

// Keep the observer and published reports separate from the dashboard-only fragment.
function ghanaEvidence(p, observer, reports) {
  const { records } = observer.projects[p.slug];
  const { verification: report } = reports;
  assert.equal(records.project[0].projectId, p.registryId);
  assert.equal(records.project[0].projectRegistryName, p.registry);
  assert.equal(records.validation.length, 0);
  assert.equal(report.periodStart, p.sample.periodStart);
  assert.equal(report.periodEnd, p.sample.periodEnd);
  const matches = records.verification.filter(
    (v) =>
      v.verificationStartDate === report.periodStart && v.verificationEndDate === report.periodEnd,
  );
  assert.equal(matches.length, 1);
  const [event] = matches;
  assert.equal(event.verificationBody, p.sample.verifier);
  const issuance = records.issuance.find(
    (i) => i.cadTrustVerificationId === event.cadTrustVerificationId,
  );
  const link = records["project-methodology"].find(
    (m) => m.cadTrustProjectMethodologyId === issuance.cadTrustProjectMethodologyId,
  );
  const method = records.methodology.find(
    (m) => m.cadTrustMethodologyId === link.cadTrustMethodologyId,
  );
  assert.equal(method.methodologyVersion, null);
  assert.equal(report.verifiedReductionsTCO2e, p.sample.quantity);
  assert.equal(
    report.verifiedReductionsTCO2e - sum(Object.values(report.buffersTCO2e)),
    report.fcpfERs,
  );
  return {
    observer: {
      observedOn: observer.observedOn,
      url: observer.base + "project/" + records.project[0].cadTrustProjectId,
      verificationId: event.verificationId,
      cadTrustVerificationId: event.cadTrustVerificationId,
      issuanceId: issuance.issuanceId,
      methodologyCode: method.methodologyCode,
      methodologyName: method.methodologyName,
      methodologyVersion: method.methodologyVersion,
    },
    reports,
  };
}

function renderGhanaEvidence({ observer, reports }, esc) {
  const { verification, validation } = reports;
  return `<section id="evidence"><h2>What do the other sources confirm?</h2>
<p>We kept this evidence separate so the table below shows what we could transfer from the dashboard alone.</p>
<div class="cards"><section class="card"><h3>CAD Trust v2</h3>
<p>The <a href="v2.html#cats-p160339">v2 record</a> links issuance <strong>${esc(observer.issuanceId)}</strong> to verification <strong>${esc(observer.verificationId)}</strong> for the same period. CAD Trust also assigns a UUID. We need to confirm which identifier qualifies as a global <code>verification_id</code>.</p>
<p>It names ${esc(observer.methodologyName)} (${esc(observer.methodologyCode)}) and leaves the version blank. CDOP v3.0.0 accepts the code but lists neither the full name nor the dashboard label.</p></section>
<section class="card"><h3>Forest Carbon Partnership Facility</h3>
<p>The <a href="${esc(verification.url)}">verification report</a> cites framework version ${esc(verification.frameworkVersion)} and confirms the reporting dates. SCS verified ${number(verification.verifiedReductionsTCO2e)} tCO₂e. The report lists ${number(verification.fcpfERs)} emission reductions after buffer allocations. Which figure should CDOP use for <code>verified_quantity</code>?</p>
<p>The <a href="${esc(validation.url)}">validation report</a> names SCS. We kept the report date (${readableDate(validation.reportDate)}) separate from the validation event date. The v2 record has no linked validation.</p></section></div></section>`;
}

export function buildProjectComparisons({
  observations,
  observer,
  ghanaReports,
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
    const evidence = p.slug === "cats-p160339" ? ghanaEvidence(p, observer, ghanaReports) : null;
    const result = mapProject(p, createMapping, validate, evidence);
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
      ...(evidence ? { supplementaryEvidence: evidence } : {}),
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
${registryTrace ? renderSerials(registryTrace, publicReports, esc, number) : evidence ? renderGhanaEvidence(evidence, esc) : `<p class="evidence">${r.question}</p>`}
<h2 id="field-details">Which project details can we transfer from CAD Trust to CDOP?</h2>
<p>We included ${count} rows from the comparison below. Each value passes its own CDOP check, but some matches still need confirmation. The record as a whole fails because required details are missing. We left the global project ID and serial numbers blank.${registryTrace ? " The serial numbers above came separately from Verra." : ""}</p>
${renderFields(result.rows)}
<h2 id="json">What the CDOP example contains</h2><a href="${reportFile}" download>Download the dashboard data, our comparison and the checks (JSON)</a>
<pre>${esc(JSON.stringify(result.fragment, null, 2))}</pre>
<details><summary>What’s missing from the full CDOP record? (${result.errors.length} errors)</summary><pre>${esc(JSON.stringify(result.errors, null, 2))}</pre></details>
<footer>This mapping uses the saved CAD Trust dashboard. <a href="v2.html#${observer.projects[p.slug].records ? p.slug : "matches"}">See the separate CAD Trust v2 review</a>. The projects in Atlas use separate, synthetic data. <a href="comparison.html#projects">Compare another project →</a></footer></main></html>`;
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
