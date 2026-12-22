// Offline replay. CADT publishes field metadata, not a JSON Schema for a project payload.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { mapRegistry, mapBodies, mapMethods, mapVerification } from "./cad-trust-fields.mjs";
import { compareDemo } from "./cad-trust-demo.mjs";
import { renderObserver } from "./observer-report.mjs";
const root = new URL("../../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
const json = (p) => JSON.parse(read(p));
const path = "examples/cad-trust/0.5.0/";
const obs = json(path + "observer.json"),
  uk = json(path + "uk.json");
const dashboard = json("examples/cad-trust/0.4.0/observations.json");
const pin = json("packages/cdop-schemas/UPSTREAM.json");
const file = "schemas/v3/Full_List.schema.json";
const raw = read("packages/cdop-schemas/" + file);
assert.equal(pin.schema_version, "3.0.0");
assert.equal(createHash("sha256").update(raw).digest("hex"), pin.files[file]);
const cdop = JSON.parse(raw);
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
const full = ajv.compile(cdop);
const total = (values) => values.reduce((a, b) => a + b, 0);
const cadTypes = {
  String: { type: "string", minLength: 1 },
  Text: { type: "string", minLength: 1 },
  URL: { type: "string", format: "uri" },
  "Array[String]": { type: "array", minItems: 1, items: { type: "string" } },
  Picklist: { type: "string" },
  "GUID (FK)": { type: "string", format: "uuid" },
  "Date (ISO 8601)": { type: "string", format: "date" },
  Year: { type: "integer" },
};
function cadCheck(data) {
  const results = [];
  for (const [table, fields] of Object.entries(obs.rules)) {
    for (const [i, row] of (data[table] ?? []).entries()) {
      for (const [key, rule] of Object.entries(fields)) {
        const value = row[key];
        if (value == null && !rule.required) continue;
        const schema = cadTypes[rule.type];
        assert(schema, rule.type);
        const result =
          value == null
            ? "Missing"
            : !ajv.validate(schema, value)
              ? "Check format"
              : rule.choices && ![value].flat().every((v) => rule.choices.includes(v))
                ? "Outside list"
                : "Fits";
        results.push({ field: table + "[" + i + "]." + key, value: value ?? null, result });
      }
    }
  }
  return results;
}
function mapDocument() {
  const fragment = {},
    checks = [];
  function field(source, target, value, note = "", use = true) {
    const parts = target.split(".");
    const def = parts.reduce((s, k) => (/^\d+$/.test(k) ? s.items : s.properties[k]), cdop);
    assert(def, target);
    if (value == null) {
      checks.push({ source, target, value: null, result: "Not supplied", note });
      return false;
    }
    const accepted = ajv.validate(def, value);
    checks.push({
      source,
      target,
      value,
      result: !accepted ? "Rejected" : use ? "Included" : "Held back",
      note,
    });
    if (!accepted || !use) return;
    let out = fragment;
    for (const [i, k] of parts.entries()) {
      if (i === parts.length - 1) out[k] = value;
      else out = out[k] ??= /^\d+$/.test(parts[i + 1]) ? [] : {};
    }
    return true;
  }
  function finish() {
    const valid = full(fragment);
    const errors = (full.errors ?? []).map((e) => ({
      path: e.instancePath,
      rule: e.keyword,
      detail: e.message,
    }));
    return { fragment, checks, valid, errors };
  }
  return { field, finish };
}
function mapProject(records, local) {
  const { field, finish } = mapDocument();
  const p = records.project[0];
  const reg = "project_registry_history.registrations.0.";
  field("projectName", "project.project_name", p.projectName);
  field(
    "projectId",
    reg + "registry_project_id",
    p.projectId,
    "The ID stays with its registry. We have no confirmed global CDOP ID.",
  );
  mapRegistry(field, p.projectRegistryName, p.projectLink, p.projectStatus);
  mapBodies(
    field,
    records.validation.map((v) => v.validationBody),
    (records.verification ?? []).map((v) => v.verificationBody),
  );
  records.validation.forEach((v, i) =>
    field(
      "Validation date",
      "project.validation." + i + ".validation_date",
      v.validationDate,
      v.validationDate ? "" : "No validation date in the saved source.",
    ),
  );
  if (p.projectDescription?.startsWith("Project Developer:"))
    field(
      "projectDescription",
      "project_stakeholder.project_developer_name",
      p.projectDescription.slice("Project Developer:".length).trim(),
      "Extracted from the explicit developer label.",
    );
  else if (p.projectDescription)
    field(
      "projectDescription",
      "project.project_description",
      p.projectDescription,
      "Confirm the description before inclusion.",
      false,
    );
  if (local) {
    field("Programme", "standard.standard.0.standard_name", local.standard);
    field("Project type", "project.mitigation.0.project_type", local.projectType);
    field(
      "Suggested classification",
      "project.mitigation.0.project_type",
      local.code === "pc" ? "Wetland Restoration" : "Afforestation",
      "Broader category for discussion.",
      false,
    );
    field("PIU serial", "unit.registry_project_id", local.projectId);
    field("PIU serial", "unit.reference.0.serial_number", local.sample.serial);
    field("Unit type", "unit.descriptor.0.type", local.sample.type);
    field("Registry forecast metric", "unit.descriptor.0.metric", p.projectUnitMetric);
    for (const [k, v] of Object.entries(local.block))
      field("PIU serial and count", "unit.credit_block.0." + k, v);
    field(
      "Vintage range",
      "vintage.vintage",
      local.sample.period,
      "This field takes a single date.",
    );
  } else {
    records.verification.forEach((v, i) => mapVerification(field, v, i));
    for (const [i, v] of records.issuance.entries()) {
      field("issuanceDate", "issuance.issuance." + i + ".date_of_issuance", v.issuanceDate);
    }
    mapMethods(field, records.methodology);
    field("projectSector[0]", "project.mitigation.0.project_sector", p.projectSector[0]);
    p.projectType.forEach((type, i) =>
      field("projectType[" + i + "]", "project.mitigation." + i + ".project_type", type),
    );
    if (p.projectCreditingProgram)
      field(
        "projectCreditingProgram",
        "crediting_program.crediting_program.0.crediting_program_name",
        p.projectCreditingProgram,
      );
    if (records.unit?.length) field("projectId", "unit.registry_project_id", p.projectId);
    for (const [i, u] of (records.unit ?? []).entries()) {
      const active = u.unitCount > 0;
      const note = active ? "" : "Zero count and reversed range. Kept in evidence only.";
      field("unitSerialId", "unit.reference." + i + ".serial_number", u.unitSerialId, note, active);
      for (const [key, val] of Object.entries({
        block_start: Number(u.unitStartBlock),
        block_end: Number(u.unitEndBlock),
        quantity: u.unitCount,
      }))
        field("unit[" + i + "]", "unit.credit_block." + i + "." + key, val, note, active);
      field(
        "unitStatus",
        "unit.status." + i + ".status",
        u.unitStatus,
        "Do not infer retirement from the reason.",
        false,
      );
    }
  }
  if (records.location.length) {
    const country = records.location[0].locationCountry;
    const loc = "project.location.0.";
    field("locationCountry", loc + "country_name", country);
    if (local)
      field(
        "ISO country name",
        loc + "country_name",
        "United Kingdom of Great Britain and Northern Ireland (the)",
        "CDOP uses the long name.",
      );
    const geography = {
      India: {
        country_code: "IND",
        geographical_region_name: "Southern Asia",
        geographical_region_code: "034",
      },
      Colombia: {
        country_code: "COL",
        geographical_region_name: "South America",
        geographical_region_code: "005",
      },
      Ghana: {
        country_code: "GHA",
        geographical_region_name: "Western Africa",
        geographical_region_code: "011",
      },
    };
    for (const [key, value] of Object.entries(
      local
        ? {
            country_code: "GBR",
            country_subdivision_name: "Scotland",
            country_subdivision_code: "GB-SCT",
            geographical_region_name: "Northern Europe",
            geographical_region_code: "154",
          }
        : geography[country],
    ))
      field("ISO or UN M49 lookup", loc + key, value);
  }
  return finish();
}
function compare(records, local) {
  return { cad: cadCheck(records), cdop: mapProject(records, local) };
}
const results = [];
for (const [id, entry] of Object.entries(obs.projects)) {
  const { records, ...search } = entry;
  if (!records) {
    results.push({ id, search });
    continue;
  }
  const before = dashboard.projects.find((x) => x.slug === id);
  assert.equal(before.registryId, records.project[0].projectId);
  assert.equal(before.name, records.project[0].projectName);
  assert(
    records.issuance.every((x) =>
      records.verification.some((v) => v.cadTrustVerificationId === x.cadTrustVerificationId),
    ),
  );
  assert(
    records.unit.every((x) =>
      records.issuance.some((i) => i.cadTrustIssuanceId === x.cadTrustIssuanceId),
    ),
  );
  const { status, statusUpdated, issued, retired, available } = before;
  results.push({
    id,
    search,
    records,
    previous: {
      status,
      statusUpdated,
      issued,
      retired,
      available,
      dashboardRows: before.issuanceRows.length,
    },
    ...compare(records),
  });
}
for (const project of uk.projects) {
  const { sample, code } = project;
  const [prefix, type, country, id, start, end, first, last, suffix] = sample.serial.split("-");
  assert.deepEqual(
    [prefix, type, country, id, suffix],
    [code.toUpperCase(), "PIU", "GB", project.projectId, "SPG"],
  );
  assert.equal(+last - +first + 1, sample.quantity);
  assert.equal(start.slice(-4) + " - " + end.slice(-4), sample.period);
  const local = {
    ...project,
    block: { block_start: +first, block_end: +last, quantity: sample.quantity },
  };
  const projectLink =
    "https://registry.spglobal.com/uklandcarbonregistry/public/" + code + "/projects/" + id;
  const proposed = {
    project: [
      {
        projectRegistryName: "UK Land Carbon Registry",
        projectId: id,
        projectName: local.name,
        projectCreditingProgram: local.standard,
        projectLink,
        projectStatus: local.status,
        projectUnitMetric: "tCO2e",
        projectType: [local.projectType],
      },
    ],
    location: [{ locationCountry: "United Kingdom", locationRegion: "Scotland" }],
    validation: [{ validationBody: local.validator }],
    unit: [
      {
        unitSerialId: sample.serial,
        unitStartBlock: first,
        unitEndBlock: last,
        unitCount: sample.quantity,
        unitType: sample.type,
        unitMetric: "tCO2e",
      },
    ],
  };
  const alternatives = cadCheck({
    project: [
      {
        projectSector: [code === "wcc" ? "Afforestation and reforestation" : "Others"],
        projectType: [
          code === "wcc" ? "Afforestation" : "Agriculture, forestry and other land use (AFOLU)",
        ],
        projectStatus: "Validated",
      },
    ],
  }).filter((x) => x.result === "Fits");
  results.push({ id: code, local, proposed, alternatives, ...compare(proposed, local) });
}
const gh = results.find((x) => x.id === "cats-p160339");
const co = results.find((x) => x.id === "cercarbono-67");
const count = total(Object.values(obs.registries));
assert.equal(count, 8824);
assert.equal(obs.observedOn, uk.observedOn);
for (const r of results.filter((r) => r.cdop)) {
  assert(r.cdop.errors.length > 0 && r.cdop.errors.every((e) => e.rule === "required"), r.id);
  if (!r.local) continue;
  assert.equal(r.cdop.fragment.unit.descriptor[0].type, "PIU");
  assert.equal(r.cdop.fragment.unit.credit_block[0].quantity, r.local.sample.quantity);
  assert.equal(r.local.predictedBuffer + r.local.predictedClaimable, r.local.issued);
  assert.equal(r.local.activeVerified + r.local.retired, 0);
  assert.equal(r.alternatives.length, 3);
  for (const [field, expected] of Object.entries({
    "project[0].projectStatus": r.id === "pc" ? "Outside list" : "Fits",
    "project[0].projectStatusDate": "Missing",
    "unit[0].unitType": "Outside list",
    "unit[0].unitSerialId": "Fits",
    "validation[0].validationBody": "Outside list",
  }))
    assert.equal(r.cad.find((x) => x.field === field)?.result, expected, field);
}
assert.equal(gh.records.unit.filter((x) => x.unitCount > 0).length, 2);
assert.equal(gh.records.unit.filter((x) => x.unitCount === 0).length, 4);
assert.equal(co.records.issuance.length, 1);
assert.equal(co.previous.dashboardRows, 54);
assert.equal(
  co.records.project[0].projectLink,
  dashboard.projects.find((x) => x.slug === co.id).link,
);

assert.equal(results.filter((r) => r.records).length, 2);
assert.equal(gh.previous.retired, total(gh.records.unit.map((u) => u.unitCount)));
assert(
  gh.records.unit.every(
    (u) =>
      u.unitStatus === "Held" &&
      (u.unitCount ? u.unitStatusReason.includes("Retirement") : true) &&
      Number(u.unitEndBlock) - Number(u.unitStartBlock) + 1 === u.unitCount,
  ),
);
assert.equal(co.records.unit.length, 0);
assert.equal(co.records.project[0].projectStatus, "Certified");
assert.equal(results.filter((r) => r.cdop?.valid === false).length, 4);
const report = {
  date: obs.observedOn,
  observer: obs.base,
  schema: obs.schema,
  registries: obs.registries,
  count,
  results,
  demo: compareDemo({
    snapshot: json("examples/cad-trust/0.7.0/demo.json"),
    baseline: json("examples/cad-trust/0.3.0/cad-trust-source.json"),
    registry: json("examples/cad-trust/0.4.0/verra-1582.json"),
    monitoring: json("examples/cad-trust/0.4.0/verra-1582-monitoring.json"),
    dashboard,
    mapProject,
    mapDocument,
  }),
};
const html = renderObserver(report).replace(/[ \t]+$/gm, "");
for (const [name, content] of Object.entries({
  "v2.html": html,
  "v2.json": JSON.stringify(report, null, 2) + "\n",
})) {
  const file = "apps/api/public/atlas/cad-trust/" + name;
  if (process.argv.includes("--check")) assert.equal(read(file), content, "Stale " + name);
  else writeFileSync(new URL(file, root), content);
}
console.log("Verified two public v2 matches, two UK trials and four separate v2 demo mappings.");
