// Generate the dashboard comparisons without making network requests.
import assert from "node:assert/strict";

import { bodyRoles, catsNote, registryLink, statusNote } from "./cad-trust-fields.mjs";
import { compareSerials, renderSerials } from "./verra-serials.mjs";

const review = {
  "verra-1582": {
    registry: "Verra",
    method: "CDM - ACM0002",
    topic: "Who were the credits retired for?",
    registryNote:
      "The registry name matches the CDOP list. Its registry ID still needs confirmation.",
    methodNote:
      "The code suggests “CDM - ACM0002”. We kept the possible name separate from the dashboard code. The dashboard omits the version. The monitoring report and v2 demo give version 17.0.",
  },
  "cercarbono-67": {
    registry: "Cercarbono",
    method: "CCB - M/LU-REDD+",
    topic: "Why do the report dates differ?",
    question:
      "The project page gives 31 December 2020, the last day of the period under review. The issuance page gives 21 September 2023. We need the report itself to confirm when the verifier published it.",
    registryNote:
      "CDOP lists Cercarbono as a programme. The project link opens EcoRegistry. Which organisation runs the registry for this project?",
    methodNote:
      "Only the displayed prefix was captured. It matches a CDOP label, but the full name and version for this batch remain unconfirmed.",
  },
  "cats-p160339": {
    registry: "CATS",
    method: null,
    topic: "What did the verifier confirm?",
    registryNote: catsNote,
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
  row("status", "project.status.0.project_status", proposed, statusNote, p.status, true);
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
  const link = registryLink(p.link);
  row("link", link.target, link.use ? "Copied" : proposed, link.note, p.link, link.use);
  if (link.use && link.target.endsWith(".registry_project_link"))
    copy("link", "project.current_registry_project_link", "Current registry page at capture.");
  if (p.slug === "verra-1582")
    copy(
      "methodology",
      "methodology.details.methodology_code",
      "The dashboard supplies the published code. The name and version have separate fields.",
    );
  row(
    "methodology",
    "methodology.details.methodology_name",
    r.method ? proposed : "Blocked by vocabulary",
    r.methodNote,
    r.method ?? p.methodology,
  );
  const missing = "Missing source value";
  const bodies = bodyRoles([p.validationBody], [s.verifier]);
  const single = bodies.size === 1;
  for (const [key, name] of [
    ["validationBody", p.validationBody],
    ["sample.verifier", s.verifier],
  ]) {
    const blank =
      key === "validationBody"
        ? "The dashboard names no validator. We left validation_vvb_id empty."
        : "The dashboard names no verifier. We did not infer one from the validator.";
    const note = single
      ? "The name and role fit. Linking the organisation to the event through " +
        (key === "validationBody" ? "validation_vvb_id" : "verification_vvb_id") +
        " still needs vvb_id."
      : "Different organisations need separate VVB records and IDs.";
    row(
      key,
      "vvb.name",
      !name ? missing : single ? "Copied" : proposed,
      name ? note : blank,
      name,
      Boolean(name && single),
    );
  }
  for (const [name, roles] of bodies)
    row(
      name === s.verifier ? "sample.verifier" : "validationBody",
      "vvb.vvb_type",
      single ? "Normalised" : proposed,
      "Each role comes from the dashboard field naming this organisation.",
      roles,
      single,
    );
  row(
    "validationDate",
    "project.validation.0.validation_date",
    p.validationDate ? proposed : missing,
    p.validationDate
      ? "The issuance page also uses this as its report date. We need the validation event to confirm its meaning."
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
      evidence.reports ? "Copied" : proposed,
      evidence.reports
        ? "The FCPF report confirms this reporting period. CDOP also has verification_id, verification_report_url and verified_quantity. The dashboard sample lacks those values."
        : evidence.monitoring
          ? "These are the serial range dates. The monitoring report covers a longer period. We withheld the dates until a verification report confirms the event."
          : "The dashboard gives this period. The public observer verification covers 2018, so its ID and verifier cannot establish the 2020 event. The dashboard lacks a report URL and verified quantity.",
      s["period" + key],
      !evidence.monitoring,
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

function otherEvidence(p, observer, monitoring) {
  const { records } = observer.projects[p.slug];
  if (p.slug === "verra-1582") {
    assert.equal(records, null);
    assert.equal(monitoring.projectId, p.registryId);
    assert.equal(monitoring.methodologyCode, p.methodology);
    assert.equal(
      sum(monitoring.breakdown.map((r) => r.quantity)),
      monitoring.reportedReductionsTCO2e,
    );
    assert(
      monitoring.periodStart < p.sample.periodStart && monitoring.periodEnd === p.sample.periodEnd,
    );
    const [first, sample] = monitoring.breakdown;
    assert.equal(first.start, monitoring.periodStart);
    assert(p.issuanceRows.some(([year, quantity]) => year === 2021 && quantity === first.quantity));
    assert.deepEqual(sample, {
      start: p.sample.periodStart,
      end: p.sample.periodEnd,
      quantity: p.sample.quantity,
    });
    return { monitoring };
  }
  assert.equal(records.project[0].projectId, p.registryId);
  assert.equal(records.project[0].projectLink, p.link);
  assert.equal(records.verification.length, 1);
  const [event] = records.verification;
  assert(event.verificationEndDate < p.sample.periodStart);
  return {
    observer: {
      observedOn: observer.observedOn,
      url: observer.base + "project/" + records.project[0].cadTrustProjectId,
      verificationId: event.verificationId,
      start: event.verificationStartDate,
      end: event.verificationEndDate,
      verifier: event.verificationBody,
    },
  };
}

function renderOtherEvidence(evidence, esc) {
  const m = evidence.monitoring;
  if (m)
    return `<p class="evidence" id="monitoring">The <a href="${esc(m.url)}">project’s monitoring report</a> cites ${esc(m.methodologyCode)} version ${esc(m.methodologyVersion)}. It reports ${number(m.reportedReductionsTCO2e)} tCO₂e from ${readableDate(m.periodStart)} to ${readableDate(m.periodEnd)}, including ${number(m.breakdown[1].quantity)} for January to June 2022. The sampled serial range covers only that last part. The <a href="v2.html#demo-verra-1582">v2 demo</a> links the batch to the longer verification period. We still need the verifier’s report for the audited volume.</p>`;
  const v = evidence.observer;
  return `<p class="evidence">${esc(review["cercarbono-67"].question)} The <a href="v2.html#cercarbono-67">v2 record</a> names ${esc(v.verifier)} for ${readableDate(v.start)} to ${readableDate(v.end)}. We kept that event separate from the dashboard’s 2020 sample.</p>`;
}

export function buildProjectComparisons({
  observations,
  observer,
  ghanaReports,
  monitoring,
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
    const evidence =
      p.slug === "cats-p160339"
        ? ghanaEvidence(p, observer, ghanaReports)
        : otherEvidence(p, observer, monitoring);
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
      supplementaryEvidence: evidence,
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
<section class="card"><h3>What period does the dashboard show?</h3>
<p>${readableDate(s.periodStart)} to ${readableDate(s.periodEnd)}<br>${esc(s.verifier ?? "The dashboard does not name the verifier")}</p>
<p><b>Report date on the project page</b><br>${readableDate(s.tableReportDate)}<br><b>Report date on the issuance page</b><br>${readableDate(s.detailReportDate)}</p></section></div>
${evidence.reports ? renderGhanaEvidence(evidence, esc) : renderOtherEvidence(evidence, esc)}
${registryTrace ? renderSerials(registryTrace, publicReports, esc, number) : ""}
<h2 id="field-details">Which project details can we transfer from CAD Trust to CDOP?</h2>
<p>We included ${count} rows from the comparison below. Each value passes its own CDOP check, but some matches still need confirmation. The record as a whole fails because required details are missing. We left the global project ID and serial numbers blank.${registryTrace ? " The serial numbers above came separately from Verra." : ""}</p>
${renderFields(result.rows)}
<h2 id="json">What the CDOP example contains</h2><a href="${reportFile}" download>Download the dashboard data, our comparison and the checks (JSON)</a>
<pre>${esc(JSON.stringify(result.fragment, null, 2))}</pre>
<details><summary>What’s missing from the full CDOP record? (${result.errors.length} errors)</summary><pre>${esc(JSON.stringify(result.errors, null, 2))}</pre></details>
<footer>This mapping uses the saved CAD Trust dashboard. <a href="v2.html#demo-${p.slug}">See the separate v2 demo mapping</a>. The projects in Atlas use separate, synthetic data. <a href="comparison.html#projects">Compare another project →</a></footer></main></html>`;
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
