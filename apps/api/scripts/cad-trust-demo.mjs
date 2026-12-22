import assert from "node:assert/strict";
import { compareSerials } from "./verra-serials.mjs";

// These are explicit correspondences in the dated export, not general ID normalisation rules.
const ids = {
  "ACI-00001": "aci",
  VCS1582: "verra-1582",
  "CDC-67": "cercarbono-67",
  P160339: "cats-p160339",
};

function totals(issues) {
  const sum = { rows: 0, Held: 0, Retired: 0, Buffer: 0, total: 0 };
  for (const { quantities, rows } of issues) {
    assert(Number.isSafeInteger(rows) && rows > 0);
    sum.rows += rows;
    for (const status of ["Held", "Retired", "Buffer"]) {
      const n = quantities[status];
      assert(Number.isSafeInteger(n) && n >= 0);
      sum[status] += n;
      sum.total += n;
    }
  }
  return sum;
}

function checkSample(records, trace, monitoring, mapDocument) {
  const { issuance, verification, methodology } = records;
  const issue = issuance.find((i) => i.issuanceId === "VCS1582-" + trace.issuance.prefix);
  const event = verification.find((v) => v.verificationId === issue.verificationId);
  assert.equal(issue.issuanceDate, trace.issuance.date);
  assert.equal(event.verificationStartDate, monitoring.periodStart);
  assert.equal(event.verificationEndDate, monitoring.periodEnd);
  assert.equal(methodology[0].methodologyCode, monitoring.methodologyCode);
  assert.equal(methodology[0].methodologyVersion, monitoring.methodologyVersion);
  const linked = issuance.filter((i) => i.verificationId === event.verificationId);
  assert.deepEqual(
    linked.map((i) => totals([i]).total).sort((a, b) => a - b),
    monitoring.breakdown.map((r) => r.quantity).sort((a, b) => a - b),
  );
  assert.equal(totals(linked).total, monitoring.reportedReductionsTCO2e);
  assert.equal(totals([issue]).total, trace.issuance.quantity);
  assert.equal(issue.quantities.Held, trace.checks.activeCredits);
  assert.equal(issue.quantities.Retired, trace.issuance.quantity - trace.checks.activeCredits);
  const blocks = new Map(issue.blocks.map((u) => [u.unitSerialId, u]));
  assert.equal(blocks.size, issue.rows);
  assert.equal(issue.blocks.length, trace.retirements.length + trace.activeHoldings.length);
  // One CDOP unit fragment per block. No positional joins across independent arrays.
  const units = [...trace.retirements, ...trace.activeHoldings].map((r) => {
    const u = blocks.get(r.serial);
    assert(u, "Missing Verra serial " + r.serial);
    assert.equal(u.unitCount, r.quantity);
    assert.equal(u.unitStatus, r.date ? "Retired" : "Held");
    const { field, finish } = mapDocument();
    field("projectId", "unit.registry_project_id", records.project[0].projectId);
    field("unitSerialId", "unit.reference.0.serial_number", u.unitSerialId);
    field("Serial start", "unit.credit_block.0.block_start", r.start);
    field("Serial end", "unit.credit_block.0.block_end", r.end);
    field("unitCount", "unit.credit_block.0.quantity", u.unitCount);
    field("unitStatus", "unit.status.0.status", u.unitStatus);
    if (r.date) {
      assert.equal(u.unitStatusDate, r.date);
      // capture.py checks these three public registry values against the export before redaction.
      field("Verra retirement reason", "unit.status.0.status_reason", r.retirementReason);
      field("Verra beneficiary", "unit.retirement.0.retirement_beneficiary", r.beneficialOwner);
      field("Verra detail", "unit.retirement.0.retirement_detail", r.retirementReasonDetails);
    }
    const { fragment, checks } = finish();
    return { fragment, checks };
  });
  return {
    issuanceId: issue.issuanceId,
    verificationId: event.verificationId,
    linkedIssuances: linked.map((i) => i.issuanceId),
    linkedQuantity: totals(linked).total,
    units,
  };
}

export function compareDemo({
  snapshot,
  baseline,
  registry,
  monitoring,
  dashboard,
  mapProject,
  mapDocument,
}) {
  assert.equal(snapshot.exportedOn, "2026-12-21");
  assert.doesNotMatch(
    JSON.stringify(snapshot),
    /testnet|orgUid|cadTrust\w+Id|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/i,
    "Remove private service metadata and internal identifiers before generating Atlas",
  );
  assert.deepEqual(Object.keys(snapshot.records).sort(), Object.keys(ids).sort());
  const results = Object.entries(ids).map(([id, slug]) => {
    const records = snapshot.records[id];
    const p = records.project[0];
    const prior = slug === "aci" ? baseline : dashboard.projects.find((d) => d.slug === slug);
    assert.equal(p.projectId, id);
    assert.equal(p.projectName, prior.name);
    assert.equal(p.projectRegistryName, prior.registry ?? prior.standard);
    if (id !== "P160339") assert.equal(p.projectLink, prior.link);
    else assert.equal(id, prior.registryId);
    const issues = records.issuance;
    assert.equal(new Set(issues.map((i) => i.issuanceId)).size, issues.length);
    for (const i of issues) {
      assert.equal(
        records.verification.filter((v) => v.verificationId === i.verificationId).length,
        1,
      );
      if (i.blocks) assert.equal(i.issuanceId, "VCS1582-15411");
    }
    const counts = totals(issues);
    const cdop = mapProject(records);
    assert(!cdop.valid && cdop.errors.every((e) => e.rule === "required"), id);
    if (slug === "aci") {
      assert.equal(p.projectStatus, "Listed");
      assert.equal(issues.length + records.validation.length + records.verification.length, 0);
    }
    if (id === "P160339") {
      assert.equal(counts.total, prior.issued);
      assert.equal(counts.Retired, prior.retired);
      assert.equal(counts.Held + counts.Buffer, prior.available);
    }
    if (id === "CDC-67")
      assert.equal(
        totals(issues.filter((i) => i.verificationId === "CDC-67-VER-1")).total,
        prior.issued,
      );
    const sample =
      id === "VCS1582"
        ? checkSample(records, compareSerials(prior, registry), monitoring, mapDocument)
        : undefined;
    return {
      id,
      slug,
      dashboardRegistryId: prior.registryId ?? prior.id,
      dashboardStatus: prior.status,
      records,
      counts,
      cdop,
      sample,
    };
  });
  return {
    exportedOn: snapshot.exportedOn,
    source: "CAD Trust v2 demo from public registry sources",
    results,
  };
}
