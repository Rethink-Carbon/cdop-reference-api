import assert from "node:assert/strict";

// These checks apply to the VCS serial format in this snapshot only.
function range(row) {
  const match = /^(\d+)-(\d+)-(\d+)-(VCS-VCU-.+)$/.exec(row.serial);
  assert(match, row.serial);
  const [, prefix, first, last, suffix] = match;
  const start = Number(first),
    end = Number(last);
  assert(Number.isSafeInteger(start) && Number.isSafeInteger(end) && start <= end);
  assert.equal(end - start + 1, row.quantity, row.serial);
  return { ...row, prefix, start, end, suffix };
}

export function compareSerials(project, registry) {
  const { sample } = project;
  assert.equal(registry.url, "https://registry.verra.org/verra/public/program/VCS");
  assert.equal(registry.projectId, project.registryId);
  assert.equal(registry.vintage, sample.vintage);
  const stamp = (date) => date.split("-").reverse().join("");
  const period = `-${project.registryId}-${stamp(sample.periodStart)}-${stamp(sample.periodEnd)}-0`;
  const issuances = registry.issuances.map(range);
  assert.equal(issuances.length, 2);
  const candidates = issuances.filter(
    (r) => r.suffix.endsWith(period) && r.quantity === sample.quantity,
  );
  assert.equal(candidates.length, 1);
  const [issue] = candidates;
  const other = issuances.find((r) => r !== issue);
  assert(other.suffix.endsWith("-1582-01072022-31122022-0"));
  assert.notEqual(other.prefix, issue.prefix);
  const retired = registry.retirements.map(range);
  const active = registry.activeHoldings.map(range).sort((a, b) => a.start - b.start);
  const matches = sample.retirements.map((quantity) => {
    const rows = retired.filter((r) => r.quantity === quantity);
    assert.equal(rows.length, 1, "Ambiguous or missing retirement");
    assert(rows[0].date >= issue.date && rows[0].date <= registry.observedOn);
    return rows[0];
  });
  assert.equal(new Set(matches).size, sample.retirements.length);
  assert.equal(matches.length, retired.length);
  assert.equal(
    active.reduce((total, r) => total + r.quantity, 0),
    sample.available,
  );
  let next = issue.start;
  for (const block of [...matches, ...active].sort((a, b) => a.start - b.start)) {
    assert.equal(block.prefix, issue.prefix);
    assert.equal(block.suffix, issue.suffix);
    assert.equal(block.start, next, "Gap or overlap in registry serials");
    next = block.end + 1;
  }
  assert.equal(next, issue.end + 1);
  return {
    source: registry.source,
    url: registry.url,
    observedOn: registry.observedOn,
    basis:
      "Project, vintage, period and issuance quantity. Each retirement quantity occurs once in each source. The dashboard shows no shared retirement ID.",
    issuance: issue,
    retirements: matches,
    activeHoldings: active,
    otherIssuances: [other],
    checks: {
      activeCredits: sample.available,
      coveredCredits: next - issue.start,
      completeCoverage: true,
      uniqueQuantities: true,
    },
  };
}

export function renderSerials(trace, esc, number) {
  const date = (value) =>
    new Date(value).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const table = (rows, label, heading) => `<table class="serials" aria-label="${label}">
  <thead><tr><th scope="col">Credits</th><th scope="col">${heading}</th><th scope="col">Verra serial range</th></tr></thead>
  <tbody>${rows.map((row) => `<tr><td><b>${number(row.quantity)} VCUs</b></td><td>${row.date ? date(row.date) : "Active"}</td><td><code>${esc(row.serial)}</code></td></tr>`).join("")}</tbody></table>`;
  const issue = trace.issuance;
  const [other] = trace.otherIssuances;
  return `<section id="serials">
  <h2>Verra serial numbers for the retired credits</h2>
  <p>Verra issued ${number(issue.quantity)} credits on ${date(issue.date)} for January to June 2022.</p><p><b>Original serial range</b><br><code>${esc(issue.serial)}</code></p>
  <p>We matched each of the six CAD Trust entries to a Verra retirement by quantity. Each quantity occurs just once in this issuance. The dates and serials come from Verra.</p>
  ${table(trace.retirements, "Retirements in CAD Trust order", "Retired on")}
  <p class="evidence">The six retirements and four active holdings cover the full issuance with no gaps or overlaps. The dashboard shows no shared retirement ID. <b>Which field in the CAD Trust API links each retirement to its Verra record?</b></p>
  <details><summary>Serial numbers for the ${number(trace.checks.activeCredits)} active credits</summary>${table(trace.activeHoldings, "Active holdings", "Status")}</details>
  <p>To check the figures, open the <a href="${esc(trace.url)}">Verra Registry ↗</a>. In Issuances, Retirements or Holdings, filter by project ID 1582 and vintage 2022. Look for serials starting with <b>${issue.prefix}-</b>. The separate ${number(other.quantity)} credits for July to December start with <b>${other.prefix}-</b> and are excluded here.</p>
  <small>Registry records checked on ${date(trace.observedOn)}. Project totals above come from CAD Trust.</small></section>`;
}
