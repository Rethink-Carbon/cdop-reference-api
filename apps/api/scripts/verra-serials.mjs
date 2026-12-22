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
  // Keep the full registry text. Two references appear under the same name.
  const owners = new Map();
  for (const row of retired) {
    for (const field of ["beneficialOwner", "retirementReason", "retirementReasonDetails"])
      assert(typeof row[field] === "string" && row[field].trim(), field);
    const name = row.beneficialOwner.split(/ [–-] /)[0];
    row.displayName = name;
    const total = owners.get(name) ?? { name, entries: 0, credits: 0 };
    total.entries++;
    total.credits += row.quantity;
    owners.set(name, total);
  }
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
    ownerTotals: [...owners.values()],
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

function renderReports(reports, esc) {
  const { VCS, WCC, PC } = reports.programmes;
  assert.deepEqual(WCC.columns, PC.columns);
  for (const program of [VCS, WCC, PC]) {
    assert(
      ["https://registry.verra.org", "https://registry.spglobal.com"].includes(
        new URL(program.url).origin,
      ),
    );
  }
  const shared = WCC.columns.Issuances.filter((field) =>
    [WCC, VCS].every(
      (p) => p.columns.Issuances.includes(field) && p.columns.Holdings.includes(field),
    ),
  );
  return `<section id="uk-reports">
  <h2>How do Verra’s reports compare with the UK reports?</h2>
  <p><a href="https://verra.org/program-notice/verra-launches-new-registry-enabling-integrated-and-efficient-user-experience/">Verra</a> and the <a href="https://www.woodlandcarboncode.org.uk/about-registry">UK Land Carbon Registry</a> both use S&amp;P Global technology. The Woodland Carbon Code and Peatland Code share the UK registry. We compared the columns in their public reports on ${esc(new Date(reports.observedOn).toLocaleDateString("en-GB", { dateStyle: "long", timeZone: "UTC" }))}. We can see the published columns, but we can’t tell if the databases or APIs behind them are the same.</p>
  <p>Six columns appear in both the <b>Issuances</b> and <b>Holdings</b> reports for all three programmes. They are ${esc(shared.join(", "))}. We could import those columns together, keeping the programme name and full serial number alongside each entry. The way each programme writes a serial range still needs checking.</p>
  <div class="cards">
  <section class="card"><h3><a href="${esc(VCS.url)}">Verra’s Verified Carbon Standard ↗</a></h3>
  <p>Issuances and Holdings also show Project ID and Issuance Date. Holdings adds Status.</p>
  <p>The retirement report shows how many credits were retired, who they were retired for and why. Verra calls these columns Retirement QTY, Beneficial Owner, Retirement Reason and Retirement Reason Details.</p></section>
  <section class="card"><h3><a href="${esc(WCC.url)}">Woodland Carbon Code ↗</a> and <a href="${esc(PC.url)}">Peatland Code ↗</a></h3>
  <p>Both UK programmes show the same default columns. Issuances and Holdings include Account Name, Project Type, Class and Measurement.</p>
  <p>The UK retirement report uses Units, Retiree and Comments. The <a href="https://www.spglobal.com/content/dam/spglobal/corporate/en/documents/general/UK_Land_Registry_User_Guide.pdf#page=105">UK guide</a> distinguishes retiring credits yourself from retiring them for someone else. Does “Retiree” mean the person who carried out the retirement or the person it was for?</p></section>
  </div>
  <p class="evidence"><b>How could CDOP keep those details separate?</b> We could record who the retirement was for and the explanation in the retirement record. We still need to agree where to put the reason. The download keeps all three Verra fields separate.</p>
  <details><summary>Possible CDOP field names</summary><p>The beneficiary could go in <code>unit.retirement[].retirement_beneficiary</code> and the explanation in <code>retirement_detail</code>. Could <code>unit.status[].status_reason</code> hold the reason for retirement?</p></details></section>`;
}

export function renderSerials(trace, reports, esc, number) {
  const date = (value) =>
    new Date(value).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const holdings = `<table class="serials" aria-label="Active holdings">
  <thead><tr><th scope="col">Credits</th><th scope="col">Status</th><th scope="col">Verra serial range</th></tr></thead>
  <tbody>${trace.activeHoldings.map((row) => `<tr><td><b>${number(row.quantity)} VCUs</b></td><td>Active</td><td><code>${esc(row.serial)}</code></td></tr>`).join("")}</tbody></table>`;
  const retirements = trace.retirements
    .map(
      (row) => `<tr>
    <td><b>${number(row.quantity)} VCUs</b><br>${date(row.date)}</td>
    <td><b>${esc(row.displayName)}</b></td>
    <td>${esc(row.retirementReason)}<small>${esc(row.retirementReasonDetails)}</small><code>${esc(row.serial)}</code></td>
    </tr>`,
    )
    .join("");
  const issue = trace.issuance;
  const [other] = trace.otherIssuances;
  return `<section id="serials">
  <h2>Who were the credits retired for?</h2>
  <div class="evidence stats">${trace.ownerTotals.map((owner) => `<span><b>${esc(owner.name)}</b>${number(owner.credits)} credits in ${owner.entries} ${owner.entries === 1 ? "entry" : "entries"}</span>`).join("")}</div>
  <p>Five entries name CO2 Advisor and give two order references. Verra names no further client. The other entry names Sunshine Coast Airport. Verra gives the reason as “Environmental Benefit” and mentions the “ACI Carbon Accreditation Scheme” in the details.</p>
  <p>Verra issued ${number(issue.quantity)} credits on ${date(issue.date)} for January to June 2022. Verra calls each credit a Verified Carbon Unit (VCU).</p><p><b>Original serial range</b><br><code>${esc(issue.serial)}</code></p>
  <p>We matched the six retirements by quantity. Each amount appears only once in this batch. The dashboard shows a dash for each note and no shared retirement ID, so we used Verra for the dates, names, reasons and serial numbers.</p>
  <table class="serials" aria-label="Retirements in CAD Trust order">
  <thead><tr><th scope="col">Credits and date</th><th scope="col">Who the retirement was for</th><th scope="col">Retirement reason, details and serial range</th></tr></thead>
  <tbody>${retirements}</tbody></table>
  <p>For CO2 Advisor, Verra repeats the order reference in both the owner and reason details fields. We show it once per row. The <a href="verra-1582.json" download>JSON download</a> includes both fields in full.</p>
  <p>Every serial number in this batch appears exactly once, either in the six retirements or in the four groups of credits still active.</p>
  <div class="evidence"><b>Does the v2 demo name Sunshine Coast Airport?</b>
  <p>Yes. The <a href="v2.html#demo-verra-1582">21 December demo</a> links the 1,629 credits to VCS1582-15411. It names Sunshine Coast Airport, mentions the ACI Carbon Accreditation Scheme and gives “Environmental Benefit” as the reason. All six retirement entries match Verra by serial, quantity, date, beneficiary, reason and detail.</p>
  <p>The <a href="https://climateactiondata.org/wp-content/uploads/2025/10/CAD-Trust-Version-2.0-Technical-Report.pdf#page=38">CAD Trust v2 specification</a> calls those fields Unit Retirement Beneficiary, Unit Retirement Detail and Unit Status Reason.</p></div>
  <details><summary>Serial numbers for the ${number(trace.checks.activeCredits)} active credits</summary>${holdings}</details>
  <p>To check the figures, open the <a href="${esc(trace.url)}">Verra Registry ↗</a>. In Issuances, Retirements or Holdings, filter by project ID 1582 and vintage 2022. Look for serials starting with <b>${issue.prefix}-</b>. The separate ${number(other.quantity)} credits for July to December start with <b>${other.prefix}-</b> and are excluded here.</p>
  <small>We checked the Verra records on ${date(trace.observedOn)}. Project totals above come from CAD Trust.</small></section>
  ${renderReports(reports, esc)}`;
}
