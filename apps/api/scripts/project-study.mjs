// Rebuild the 12 public case studies offline. Keep upstream records outside the demo database.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import Ajv from "ajv/dist/2020.js";
import formats from "ajv-formats";
import { renderStudy } from "./project-study-page.mjs";
const root = new URL("../../../", import.meta.url);
const load = (p) => readFileSync(new URL(p, root), "utf8");
const source = (p) => JSON.parse(load("examples/cad-trust/0.6.0/" + p + ".json"));
const obs = source("observer"),
  verra = source("verra"),
  cases = source("cases");
const pin = JSON.parse(load("packages/cdop-schemas/UPSTREAM.json"));
assert.equal(pin.schema_version, "3.0.0");
const ajv = new Ajv({ strict: false, allErrors: true });
formats(ajv);
const contracts = {};
for (const [path, sha] of Object.entries(pin.files)) {
  if (!path.startsWith("schemas/v3/") || !path.endsWith(".schema.json")) continue;
  const raw = load("packages/cdop-schemas/" + path);
  assert.equal(createHash("sha256").update(raw).digest("hex"), sha);
  const def = JSON.parse(raw);
  contracts[path.split("/").at(-1).split(".")[0]] = { def, test: ajv.compile(def) };
}
assert.equal(Object.keys(contracts).length, 18);
const full = contracts.Full_List.def;
const countries = {
  Colombia: ["COL", "South America", "005"],
  Thailand: ["THA", "South-eastern Asia", "035"],
  Chile: ["CHL", "South America", "005"],
  Ethiopia: ["ETH", "Eastern Africa", "014"],
  Egypt: ["EGY", "Northern Africa", "015"],
  Ghana: ["GHA", "Western Africa", "011"],
  "Republic of Korea": ["KOR", "Eastern Asia", "030"],
  Argentina: ["ARG", "South America", "005"],
  Uzbekistan: ["UZB", "Central Asia", "143"],
  Pakistan: ["PAK", "Southern Asia", "034"],
};
const target = (path) =>
  path.split(".").reduce((s, x) => (/^\d+$/.test(x) ? s.items : s.properties[x]), full);
const normal = (v) => (typeof v === "string" ? v.trim() : v);
// Preserve evidence about absent or ambiguous fields. Never populate a field merely because its type accepts text.
function mapping() {
  const rows = [],
    fragment = {};
  function put(from, path, value, why = "", hold = false) {
    if (value == null || value === "") return;
    const schema = target(path);
    assert(schema, path);
    const ok = ajv.validate(schema, value);
    rows.push({ from, path, value, decision: !ok ? "Rejected" : hold ? "Review" : "Mapped", why });
    if (hold || !ok) return false;
    let node = fragment;
    const parts = path.split(".");
    for (const [i, k] of parts.entries()) {
      if (i === parts.length - 1) node[k] = value;
      else node = node[k] ??= /^\d+$/.test(parts[i + 1]) ? [] : {};
    }
    return true;
  }
  function keep(from, value, why) {
    if (value != null) rows.push({ from, value, decision: "Separate", why });
  }
  return { rows, fragment, put, keep };
}
function project(key, raw) {
  const map = mapping(),
    { put, keep } = map;
  const direct = key === "delta",
    p = direct ? null : raw.project;
  const registry = direct ? raw.registry : p.projectRegistryName;
  const name = direct ? raw.title : p.projectName,
    id = direct ? raw.id : p.projectId,
    status = direct ? raw.status : p.projectStatus;
  const link = direct ? raw.source : p.projectLink;
  const reg = "project_registry_history.registrations.0.";
  put("Project name", "project.project_name", name.trim());
  put("Registry ID", reg + "registry_project_id", id, "Unique within this registry.");
  put("Registry name", reg + "registry_name", registry);
  const rootLink = /^https?:\/\/[^/]+\/?$/.test(link);
  put(
    "Registry link",
    reg + "registry_project_link",
    link,
    rootLink ? "Registry homepage only." : "",
    rootLink,
  );
  put("Status", "project.status.0.project_status", status);
  const standard = direct
    ? raw.standard
    : registry === "CDM UNFCCC"
      ? "CDM Standard & Methodologies"
      : registry === "BioCarbon Standard"
        ? registry
        : null;
  put(
    "Programme",
    "standard.standard.0.standard_name",
    standard,
    registry === "CDM UNFCCC" ? "CDM standard label in CDOP." : "",
  );
  const alias = {
    "CDM UNFCCC": "CDM Registry",
    "BioCarbon Standard": "Biocarbon Registry (BCR)",
    "Carbon Assets Tracking System (CATS)": "Carbon Assets Trading System (CATS)",
    Carbono: "EcoRegistry",
  }[registry];
  put(
    "Possible registry label",
    reg + "registry_name",
    alias,
    "Accepted spelling alone does not confirm registry identity.",
    true,
  );
  const locations = direct
    ? [{ locationCountry: raw.country, locationRegion: raw.province }]
    : raw.location;
  for (const [i, loc] of locations.entries()) {
    const q = "project.location." + i + ".",
      c = loc.locationCountry;
    if (!c) continue;
    const [code, region, m49] = countries[c];
    if (!put("Country", q + "country_name", c) && c === "Republic of Korea")
      put("ISO name", q + "country_name", "Korea (the Republic of)", "Normalised country name.");
    put("ISO 3166", q + "country_code", code);
    put("UN M49", q + "geographical_region_name", region);
    put("UN M49", q + "geographical_region_code", m49);
    if (direct) {
      put("Province", q + "country_subdivision_name", raw.province);
      put("ISO 3166-2", q + "country_subdivision_code", "PK-SD");
      put("City", q + "city", raw.city);
    } else keep("Region", loc.locationRegion, "A registry region may span multiple subdivisions.");
    keep("Coordinates", loc.locationGis, "A point cannot establish a project boundary.");
  }
  if (direct) {
    put("Registration", reg + "registration_date", raw.registered);
    put(
      "Registration",
      "project.project_registration_date",
      raw.registered,
      "Project registration shown by Verra.",
    );
    put("Methodology", "methodology.details.methodology_code", raw.method);
    put(
      "VCS methodology label",
      "methodology.details.methodology_name",
      "VCS - " + raw.method,
      "CDOP label corresponding to the registry code.",
    );
    put("Programme", "methodology.details.crediting_program", registry);
    put("Validator", "vvb.name", raw.validator);
    put(
      "Annual estimate",
      "estimations.mitigation.0.estimated_annual_emissions_mitigation",
      raw.annualEstimate,
    );
    put("Buffer", "project.buffer_pool.0.buffer_pool_deposits", raw.buffer);
    put("Credit type", "unit.descriptor.0.type", raw.unit);
    put("Registry ID", "unit.registry_project_id", id);
    put(
      "Crediting period",
      "project.crediting_period.0.current_crediting_period_duration",
      60,
      "Derived from 19 Feb 2015 through 18 Feb 2075, inclusive.",
    );
    put("Sector", "project.mitigation.0.project_sector", raw.scope);
    raw.activities.forEach((a, i) =>
      put("AFOLU activity", "project.mitigation." + i + ".project_type", a),
    );
    keep(
      "Estimated project start",
      raw.estimatedStart,
      "Keep separate from the registration date.",
    );
    keep(
      "Account totals",
      [raw.issued, raw.active, raw.retired, raw.cancelled],
      "Issued, active, retired and cancelled totals are not individual transactions.",
    );
    keep(
      "Report filenames",
      raw.verificationReportFilenames,
      "Names do not supply report URLs or prove verified quantities.",
    );
  } else {
    keep(
      "CAD Trust project UUID",
      p.cadTrustProjectId,
      "Global CDOP identity remains unconfirmed.",
    );
    keep("Status date", p.projectStatusDate, "No corresponding date in the project status object.");
    keep(
      "Project metric",
      p.projectUnitMetric,
      "Project-level metric alone does not establish unit type or quantity.",
    );
    if (p.projectDescription?.startsWith("Project Developer:")) {
      put(
        "Named developer",
        "project_stakeholder.project_developer_name",
        p.projectDescription.split(":").slice(1).join(":").trim().replace(/,$/, ""),
        "Extracted from the developer label.",
      );
    } else if (p.projectDescription && p.projectDescription !== "No Description") {
      put(
        "Description",
        "project.project_description",
        p.projectDescription,
        "Only a source excerpt was retained.",
        p.projectDescription.endsWith("…"),
      );
    }
    p.projectSector.forEach((s, i) =>
      put(
        "Project sector",
        "project.mitigation." + i + ".project_sector",
        s,
        "CDOP expects a coded sector.",
      ),
    );
    p.projectType.forEach((s, i) =>
      put("Project type", "project.mitigation." + i + ".project_type", s),
    );
    put(
      "Crediting programme",
      "crediting_program.crediting_program.0.crediting_program_name",
      p.projectCreditingProgram,
    );
    raw.stakeholder.forEach((s, i) => {
      const prefix = "project_stakeholder.stakeholders." + i + ".";
      put("Stakeholder", prefix + "project_stakeholder_name", normal(s.stakeholderName));
      put("Role", prefix + "project_stakeholder_type", s.stakeholderType);
      if (s.stakeholderType === "Owner")
        put("Owner", prefix + "project_stakeholder_type", "Project owner", "Explicit owner role.");
    });
    for (const [i, v] of raw.validation.entries()) {
      const q = "project.validation." + i + ".";
      put("Validation ID", q + "validation_id", v.validationId);
      put("Validation date", q + "validation_date", v.validationDate);
      put("Validation type", q + "validation_type", v.validationType);
      put(
        "Crediting start",
        q + "current_crediting_period_start_date",
        v.validationCreditPeriodStartDate,
      );
      put(
        "Crediting end",
        q + "current_crediting_period_end_date",
        v.validationCreditPeriodEndDate,
      );
    }
    const bodies = [
      ...new Set(
        [
          ...raw.validation.map((v) => v.validationBody),
          ...raw.verification.map((v) => v.verificationBody),
        ].filter(Boolean),
      ),
    ];
    for (const body of bodies)
      put(
        "Validation or verification body",
        "vvb.name",
        body,
        bodies.length > 1 ? "Multiple bodies. Keep their individual roles." : "",
        bodies.length > 1,
      );
    for (const [i, v] of raw.verification.entries()) {
      const q = "project.verification." + i + ".";
      put(
        "Verification reference",
        q + "verification_id",
        v.verificationId,
        "Local reference has no confirmed global scope.",
        true,
      );
      put("Verification start", q + "verification_reporting_period_start", v.verificationStartDate);
      put("Verification end", q + "verification_reporting_period_end", v.verificationEndDate);
    }
    raw.methodology.forEach((m) => {
      const multiple = raw.methodology.length > 1;
      const note = multiple
        ? "More than one methodology. Resolve the version and link before selecting a single record."
        : "";
      put(
        "Methodology code",
        "methodology.details.methodology_code",
        m.methodologyCode,
        note,
        multiple,
      );
      put(
        "Methodology name",
        "methodology.details.methodology_name",
        m.methodologyName,
        note,
        multiple,
      );
      keep(
        "Version",
        m.methodologyVersion,
        "Do not substitute a version string for a methodology version ID.",
      );
    });
    raw.issuance.forEach((a, i) => {
      const q = "issuance.issuance." + i + ".";
      put(
        "Issuance reference",
        q + "batch_identifier",
        a.issuanceId,
        "Registry reference. Global uniqueness is unconfirmed.",
        true,
      );
      put("Issue date", q + "date_of_issuance", a.issuanceDate);
      keep(
        "Linked verification",
        a.cadTrustVerificationId,
        "Preserved as a CAD Trust relationship.",
      );
    });
    for (const [i, c] of raw["co-benefit"].entries()) {
      const q = "cobenefits.sdgs_the_project_plans_to_contribute_to." + i;
      const n = c.coBenefitId.match(/^SDG (\d+) /)?.[1];
      if (!put("SDG", q, c.coBenefitId) && n)
        put(
          "SDG " + n,
          q,
          target(q).enum.find((x) => x.startsWith("SDG " + n + ":")),
          "Matched by goal number. Impact is not inferred.",
        );
    }
    raw.estimation.forEach((x, i) =>
      put(
        "Period forecast",
        "estimations.mitigation." + i + ".estimated_total_emissions_mitigation",
        x.estimationUnitCount,
        "Forecast for " + x.estimationStartDate + " to " + x.estimationEndDate + ".",
      ),
    );
    raw.label.forEach((x) =>
      put(
        "Unit label",
        "unit.accreditation.0.unit_level_accreditation",
        x.labelName,
        "An authorisation is not automatically an accreditation.",
        true,
      ),
    );
  }
  return { ...map, name, registry, id, status, link };
}
function unit(u, projectId) {
  const { put, keep, fragment, rows } = mapping();
  put("Project ID", "unit.registry_project_id", projectId);
  put("Unit serial", "unit.reference.0.serial_number", u.unitSerialId);
  put("Unit status", "unit.status.0.status", u.unitStatus, "No silent renaming of Held or Issued.");
  if (fragment.unit.status) put("Reason", "unit.status.0.status_reason", u.unitStatusReason);
  else keep("Reason", u.unitStatusReason, "Status not mapped.");
  put("Metric", "unit.descriptor.0.metric", u.unitMetric);
  put(
    "CAD Trust activity",
    "unit.descriptor.0.type",
    u.unitType,
    "CDOP expects a credit instrument here.",
  );
  put(
    "Vintage year",
    "vintage.vintage",
    String(u.unitVintageYear),
    "A single year cannot supply a full date.",
  );
  keep("Status date", u.unitStatusDate, "No status date field in unit.status.");
  keep(
    "ITMO reference",
    u.unitItmosReferenceId,
    "Keep the international transfer reference separate from the credit serial.",
  );
  if (u.unitStatus === "Retired") {
    put("Beneficiary", "unit.retirement.0.retirement_beneficiary", u.unitRetirementBeneficiary);
    put("Details", "unit.retirement.0.retirement_detail", u.unitRetirementDetail);
  }
  const lo = Number(u.unitStartBlock),
    hi = Number(u.unitEndBlock);
  const numeric =
    [u.unitStartBlock, u.unitEndBlock].every((x) => /^\d+$/.test(x)) &&
    Number.isSafeInteger(lo) &&
    Number.isSafeInteger(hi);
  const range = !numeric
    ? "Text endpoints"
    : u.unitCount === 0
      ? "Zero balance"
      : hi < lo || hi - lo + 1 !== u.unitCount
        ? "Range conflict"
        : "Matches";
  if (range === "Matches") {
    put("First unit", "unit.credit_block.0.block_start", lo);
    put("Last unit", "unit.credit_block.0.block_end", hi);
    put("Block size", "unit.credit_block.0.quantity", u.unitCount);
  } else
    keep(
      "Block",
      [u.unitStartBlock, u.unitEndBlock, u.unitCount],
      range + ". Preserve the source block without changing it.",
    );
  return { unitId: u.cadTrustUnitId, fragment, rows, range };
}
// A POD is a subset of Full List. Strip every undeclared field before validating it.
function projectTo(value, s) {
  if (value === undefined || !s) return;
  if (s.items && Array.isArray(value)) {
    const items = value.map((v) => projectTo(v, s.items)).filter((x) => x !== undefined);
    return items.length ? items : undefined;
  }
  if (s.properties && typeof value === "object" && value !== null) {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      const result = projectTo(v, s.properties[k]);
      if (result !== undefined) out[k] = result;
    }
    return Object.keys(out).length ? out : undefined;
  }
  return value;
}
function check(inputs) {
  return Object.fromEntries(
    Object.entries(contracts).map(([key, { def, test }]) => {
      const unique = new Map();
      for (const input of inputs) {
        const piece = projectTo(input, def) ?? {};
        const hash = JSON.stringify(piece);
        if (unique.has(hash)) continue;
        const ok = test(piece);
        const errors = (test.errors ?? []).map((e) => [e.instancePath || "/", e.message].join(" "));
        unique.set(hash, { ok, errors, empty: !Object.keys(piece).length });
      }
      const tests = [...unique.values()];
      const passed = tests.filter((t) => !t.empty && t.ok).length;
      const state = tests.every((t) => t.empty)
        ? "No data"
        : passed === tests.length
          ? "Pass"
          : passed
            ? "Mixed"
            : "Incomplete";
      return [
        key,
        {
          state,
          passed,
          checked: tests.length,
          errors: [...new Set(tests.flatMap((t) => t.errors))],
        },
      ];
    }),
  );
}
function study(key) {
  const raw = key === "delta" ? verra : obs.records[key],
    m = project(key, raw);
  const units = (raw.unit instanceof Array ? raw.unit : []).map((x) => unit(x, m.id));
  const inputs = units.length ? units.map((u) => ({ ...m.fragment, ...u.fragment })) : [m.fragment];
  const contracts = check(inputs);
  const counts = Object.fromEntries(
    ["validation", "verification", "issuance", "unit", "methodology"].map((k) => [
      k,
      Array.isArray(raw[k]) ? raw[k].length : null,
    ]),
  );
  if (key !== "delta") {
    assert(
      raw.issuance.every((x) =>
        raw.verification.some((v) => v.cadTrustVerificationId === x.cadTrustVerificationId),
      ),
    );
    assert(
      raw.unit.every((u) =>
        raw.issuance.some((x) => x.cadTrustIssuanceId === u.cadTrustIssuanceId),
      ),
    );
  }
  const publicSource =
    key === "delta" ? verra.source : obs.base + "project/" + raw.project.cadTrustProjectId;
  return {
    key,
    name: m.name,
    id: m.id,
    registry: m.registry,
    status: m.status,
    link: m.link,
    publicSource,
    counts,
    raw,
    fragment: m.fragment,
    fields: m.rows,
    units,
    contracts,
  };
}
const result = cases.map((c) => {
  const primary = study(c.key);
  assert.equal(primary.id, c.id);
  return { ...c, primary, other: c.related ? study(c.related) : undefined };
});
assert.equal(new Set(result.map((r) => r.key)).size, 12);
assert.equal(result.filter((c) => c.primary.contracts.Issuances.state === "Pass").length, 6);
assert.equal(new Set(result.map((c) => c.place)).size, 11);
assert.equal(result.filter((c) => c.primary.raw.project?.cadTrustProjectId).length, 11);
assert.equal(obs.date, verra.date);
const studyByKey = (key) => result.find((r) => r.key === key).primary;
const retired = (k) => studyByKey(k).raw.unit.filter((u) => u.unitStatus === "Retired");
const sum = (arr) => arr.reduce((a, b) => a + b.unitCount, 0);
assert.equal(sum(retired("baudo")), 1701353);
assert.equal(sum(retired("bangkok")), 1916);
assert(retired("bangkok").every((r) => r.unitRetirementBeneficiary && r.unitRetirementDetail));
assert.equal(
  studyByKey("baudo").fragment.cobenefits.sdgs_the_project_plans_to_contribute_to.length,
  8,
);
assert.equal(studyByKey("cooking").units.filter((v) => v.range === "Zero balance").length, 28);
assert.equal(studyByKey("icraft").units.filter((v) => v.range === "Zero balance").length, 15);
assert.equal(studyByKey("sihwa").counts.issuance, 19);
assert.equal(verra.issued - verra.active - verra.retired - verra.cancelled, 30621);
assert(result.every((c) => c.primary.contracts.Full_List.state === "Incomplete"));
const report = { version: pin.schema_version, date: obs.date, projects: result };
const files = {
  "projects.json": JSON.stringify(report) + "\n",
  "projects.html": renderStudy(report).replace(/[ \t]+$/gm, ""),
};
for (const [file, text] of Object.entries(files)) {
  const path = "apps/api/public/atlas/cad-trust/" + file;
  if (process.argv.includes("--check")) assert(load(path) === text, "Rebuild " + file);
  else writeFileSync(new URL(path, root), text);
}
console.log(
  "Checked 12 public cases and a separate CDM identity candidate against all 18 CDOP documents.",
);
