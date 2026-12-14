// Replay the evidence for the 14 December review. Judgements are recorded in the register.
// Never infer a resolution from an accepted payload: several tests deliberately submit bad data.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { projectExamples, feedbackId } from "./feedback-projects.mjs";
import { projectReview } from "./project-findings.mjs";
import { explanations } from "./feedback-examples.mjs";

const root = new URL("../../../", import.meta.url);
const read = (file) => readFileSync(new URL(file, root), "utf8");
const base = "packages/cdop-schemas/";
const pin = JSON.parse(read(base + "UPSTREAM.json"));
assert.equal(
  pin.commit,
  "380aa0eac27876405efde5eac9d52b1408c62182",
  "Reassess the findings for the new release",
);
const schemas = {},
  examples = {},
  validators = {},
  fields = [],
  paths = {},
  invalidNames = [],
  unknownExamplePaths = [];
for (const [path, hash] of Object.entries(pin.files)) {
  const data = read(base + path);
  assert.equal(createHash("sha256").update(data).digest("hex"), hash, path);
  if (path.startsWith("schemas/")) schemas[path.split("/").pop().split(".")[0]] = JSON.parse(data);
  else examples[path.split("/").pop().split(".")[0]] = JSON.parse(data);
}
function inspect(pod, s, path = "", required = false) {
  const node = s.items ?? s;
  if (node.properties) {
    for (const [key, child] of Object.entries(node.properties)) {
      if (!/^[a-z][a-z0-9_]*$/.test(key)) invalidNames.push({ pod, path, key });
      inspect(pod, child, (path ? path + "." : "") + key, node.required?.includes(key) ?? false);
    }
  } else {
    assert(node["x-cdop-field-id"], pod + " " + path);
    fields.push({ pod, path, required, node });
  }
  if (pod === "Full_List") paths[path] = s;
}
function checkKeys(s, data, path) {
  if (Array.isArray(data))
    data.forEach((item, i) => checkKeys(s.items, item, path + "[" + i + "]"));
  else if (data && typeof data === "object")
    for (const [key, value] of Object.entries(data)) {
      const child = s.properties?.[key];
      if (!child) unknownExamplePaths.push(path + "." + key);
      else checkKeys(child, value, path + "." + key);
    }
}
const example = (pod) =>
  examples[pod === "Project_Approach_Details" ? "project_approach_and_details" : pod.toLowerCase()];
for (const [pod, schema] of Object.entries(schemas)) {
  inspect(pod, schema);
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  validators[pod] = ajv.compile(schema);
  assert(validators[pod](example(pod)), pod + " baseline must validate before any changes");
  checkKeys(schema, example(pod), pod);
}
assert.equal(Object.keys(validators).length, 18);
assert.equal(Object.keys(examples).length, 18);
const full = schemas.Full_List;
const history = "project_registry_history";
const validation = "project.validation",
  verification = "project.verification",
  issue = "issuance.issuance";
const reg = history + ".registrations",
  status = "project.status.project_status";
const evidence = {};
function record(id, facts) {
  assert(!evidence[id]);
  evidence[id] = { facts, tests: [] };
}
function test(id, pod, label, change) {
  const doc = globalThis.structuredClone(example(pod));
  change(doc);
  assert.notDeepEqual(doc, example(pod), label);
  const validate = validators[pod];
  const accepted = validate(doc);
  evidence[id].tests.push({
    pod,
    label,
    accepted,
    errors: (validate.errors ?? []).map((e) => [e.instancePath, e.keyword, e.message]),
  });
}
const validationTest = (id, label, change) =>
  test(id, "Validation_Metadata", label, (d) => change(d.project.validation[0]));
const verificationTest = (id, label, change) =>
  test(id, "Verification_Metadata", label, (d) => change(d.project.verification[0]));
const registryTest = (id, label, change) =>
  test(id, "Registry_Metadata", label, (d) => change(d.project_registry_history));
const fullTest = (id, label, change) => test(id, "Full_List", label, change);
const unique = (values) => [...new Set(values)].sort();
const node = (p) => paths[p].items ?? paths[p];
const keys = (p) => Object.keys(node(p).properties);
const choices = (p) => node(p).enum;
const required = (p) => node(p).required ?? [];
const meta = (k) => unique(fields.map((f) => f.node["x-cdop-" + k]));
const matching = (pattern) => Object.keys(paths).filter((p) => pattern.test(p));
const idFields = fields.filter((f) => f.path.endsWith("_id"));
const describe = (p) => ({
  type: node(p).type,
  description: node(p).description,
  reference: node(p)["x-cdop-references"],
});
const fieldPath = (p) => node(p)["x-cdop-field-path"];
const podsWith = (key) => unique(fields.filter((f) => f.path === key).map((f) => f.pod));
record(1, {
  validationID: fieldPath(validation + ".validation_id"),
  malformed: fields.filter((f) => f.path.split(".").pop() === "_id").length,
});
validationTest(1, "Replace validation_id with _id", (v) => {
  v._id = v.validation_id;
  delete v.validation_id;
});
record(2, {
  invalidNames,
  duration: fieldPath("project.crediting_period.current_crediting_period_duration"),
  tracking: fieldPath(
    "cobenefits.cobenefit_target.overview_of_the_projects_approach_to_track_and_quantify",
  ),
});
record(3, {
  start: fieldPath("unit.credit_block.block_start"),
  pods: podsWith("unit.credit_block.block_start"),
  required: required("unit.credit_block"),
  malformed: matching(/credit_blockblock_start/),
});
for (const pod of ["Full_List", "Unit_Description"])
  test(3, pod, "Remove nested block_start", (d) => delete d.unit.credit_block[0].block_start);
record(4, { validated: Object.keys(validators), unknownExamplePaths });
record(5, { required: full.required, unit: paths.unit.type, vintage: paths.vintage.type });
fullTest(5, "Omit unit, vintage, agreement and additionality before issuance", (d) => {
  for (const k of ["issuance", "unit", "vintage", "agreement", "additionality"]) delete d[k];
});
const standard = "standard.standard.standard_name";
record(6, { VCS: choices(standard).filter((x) => x.includes("VCS")) });
fullTest(
  6,
  "Use legacy Verificed spelling",
  (d) => (d.standard.standard[0].standard_name = "Verificed Carbon Standard (VCS)"),
);
record(7, {
  occurrences: fields.length,
  mutability: meta("mutability"),
  visibility: meta("public-private"),
  preIssuance: meta("pre-issuance-inclusion"),
  sources: meta("data-source"),
  optionalAnnotation: fields.filter((f) => "x-cdop-required-optional" in f.node).length,
});
record(8, {
  activity: matching(/activity_type$/),
  projectTypeCount: choices("project.mitigation.project_type").length,
});
fullTest(
  8,
  "Supply a project type outside the list",
  (d) => (d.project.mitigation = [{ project_type: "UNLISTED" }]),
);
record(9, {
  stages: choices("agreement.project_financing_stage"),
  sameAsProject:
    JSON.stringify(choices(status)) ===
    JSON.stringify(choices("agreement.project_financing_stage")),
});
fullTest(
  9,
  "Use obsolete Feasability",
  (d) => (d.agreement.project_financing_stage = "Feasability"),
);
fullTest(
  9,
  "Use correct Feasibility spelling",
  (d) => (d.agreement.project_financing_stage = "Feasibility"),
);
record(10, {
  global: describe("project.project_id"),
  local: describe(reg + ".registry_project_id"),
  batch: describe(issue + ".batch_identifier"),
  obsolete: matching(/project_identifier$|project_id_type$/),
});
fullTest(10, "Empty global project ID", (d) => (d.project.project_id = ""));
record(11, {
  identifiers: unique(idFields.map((f) => f.path)),
  nonString: idFields.filter((f) => f.node.type !== "string").map((f) => f.path),
  validationLink: describe("estimations.validation_id"),
});
validationTest(11, "Use an integer validation ID", (v) => (v.validation_id = 1));
validationTest(11, "Use a lettered validation ID", (v) => (v.validation_id = "VAL-007"));
record(12, {
  states: choices("unit.status.status"),
  reason: describe("unit.status.status_reason"),
  eventLog: matching(/^unit\..*event/),
});
test(
  12,
  "Unit_Description",
  "Use old combined buffer state",
  (d) => (d.unit.status[0].status = "Deposited Released"),
);
record(13, {
  statuses: choices(status),
  separate: matching(/^project\..*(lifecycle|authori[sz]ation|is_active)$/),
});
fullTest(
  13,
  "Mark both Registered and Inactive as current",
  (d) =>
    (d.project.status = ["Registered", "Inactive"].map((project_status) => ({
      project_status,
      is_current: true,
    }))),
);
record(14, {
  issuanceFields: keys(issue),
  link: describe(issue + ".verification_id"),
  required: required(issue),
});
test(
  14,
  "Issuances",
  "Omit verification link on first batch",
  (d) => delete d.issuance.issuance[0].verification_id,
);
record(15, {
  histories: Object.fromEntries(
    matching(/\.status$/)
      .filter((p) => paths[p].type === "array")
      .map((p) => [p, keys(p)]),
  ),
  watermark: paths[history + ".last_updated_at"].format,
});
record(16, {
  estimationArrays: matching(/^estimations\.[^.]+$/).filter((p) => paths[p].type === "array"),
  unitArrays: keys("unit").filter((k) => paths["unit." + k].type === "array"),
  validation: keys(validation),
});
test(16, "Estimations", "Duplicate only the first vintage row", (d) =>
  d.estimations.vintage_mitigation.push({ ...d.estimations.vintage_mitigation[0] }),
);
test(16, "Unit_Description", "Add a second credit block without a second reference", (d) =>
  d.unit.credit_block.push({ quantity: 1, block_start: 2, block_end: 2 }),
);
record(17, {
  location: keys("geolocation_file.location"),
  project: describe("geolocation_file.project_id"),
  statuses: choices("geolocation_file.location.file_status"),
});
record(18, {
  formats: unique(fields.map((f) => f.node.format).filter(Boolean)),
  timestampFormat: paths["geolocation_file.location.file_created_on"].format ?? null,
});
verificationTest(
  18,
  "Supply a correctly formatted report URL",
  (v) => (v.verification_report_url = ["https://example.com/report.pdf"]),
);
verificationTest(18, "Supply a non-URL report", (v) => (v.verification_report_url = ["not a URL"]));
registryTest(18, "Use a malformed update timestamp", (r) => (r.last_updated_at = "yesterday"));
const fullFields = fields.filter((f) => f.pod === "Full_List");
record(19, {
  requiredPrivate: fullFields
    .filter((f) => f.required && f.node["x-cdop-public-private"] === "private")
    .map((f) => f.path),
  accountEntity: !!paths.account,
  priceRequired: required("unit").includes("expected_carbon_credit_price"),
});
test(19, "Unit_Description", "Omit private owner account", (d) => delete d.unit.owner_account_id);
record(20, {
  required: required("project").includes("compliance_market_id"),
  minItems: paths["project.compliance_market_id"].minItems,
});
assert(!("compliance_market_id" in example("Full_List").project));
fullTest(20, "Empty compliance list", (d) => (d.project.compliance_market_id = []));
fullTest(20, "One compliance market ID", (d) => (d.project.compliance_market_id = ["EXAMPLE-01"]));
const program = "crediting_program.crediting_program.crediting_program_name";
const registry = "registry.registry_name",
  method = "methodology.details.methodology_name";
record(21, {
  accreditation: podsWith("standard.carbon_standard_level_accreditation"),
  standard: keys("standard"),
  registryProgramLink: describe(reg + ".crediting_program_id"),
  programs: choices(program).length,
  standards: choices(standard).length,
  registries: choices(registry).length,
});
fullTest(21, "Pair the Woodland Carbon Code programme with the VCS standard", (d) => {
  d.crediting_program.crediting_program[0].crediting_program_name = "Woodland Carbon Code";
  d.standard.standard[0].standard_name = "Verified Carbon Standard (VCS)";
});
record(22, {
  fields: keys("methodology.details"),
  version: keys("methodology_version.details"),
  enumLength: choices(method).length,
});
test(
  22,
  "Methodology_Metadata",
  "Supply a new methodology name",
  (d) => (d.methodology.details.methodology_name = "WCC - Future method"),
);
record(23, { fields: keys("project.buffer_pool") });
record(24, { risk: describe("project.project_risk") });
fullTest(
  24,
  "Supply a nested risk object",
  (d) => (d.project.project_risk = { natural: { fire: 1 } }),
);
fullTest(24, "Supply unstructured text", (d) => (d.project.project_risk = "not json"));
record(25, { types: choices("unit.descriptor.type") });
for (const type of ["WCU", "PCU", "VER, CER"])
  test(25, "Unit_Description", "Use " + type, (d) => (d.unit.descriptor[0].type = type));
record(26, {
  openObjects: Object.values(paths).filter((v) => (v.items ?? v).additionalProperties === true)
    .length,
});
fullTest(
  26,
  "Add misspelled project_nmae alongside the required name",
  (d) => (d.project.project_nmae = "typo"),
);
fullTest(26, "Replace required project name with typo", (d) => {
  d.project.project_nmae = d.project.project_name;
  delete d.project.project_name;
});
record(27, {
  transportFields: matching(
    /(last_updated_at|modified_at|cursor|page_size|change_feed|deleted_at|tombstone)$/,
  ),
  registryTimestamp: describe(history + ".last_updated_at"),
});
const uk = ["Woodland Carbon Code", "IUCN UK Peatland Programme"];
const calculators = [
  "WCC - Carbon Calculation Spreadsheet",
  "Peatland Code - Emissions Calculator",
];
record(28, {
  standards: choices(standard).filter((s) => /Woodland|Peatland/.test(s)),
  programs: choices(program).filter((x) => uk.includes(x)),
  methods: choices(method).filter((x) => calculators.includes(x)),
});
for (const [i, name] of uk.entries())
  fullTest(28, name + " and calculator", (d) => {
    d.crediting_program.crediting_program[0].crediting_program_name = name;
    d.standard.standard[0].standard_name = i === 0 ? name : "Peatland Code";
    d.methodology.details.crediting_program = name;
    d.methodology.details.methodology_name = calculators[i];
  });
record(29, {
  accreditation: required("unit.accreditation"),
  compliance: required("unit.compliance"),
  corsia: Object.fromEntries(
    matching(/eligibility$|carbon_standard_level_accreditation$/).map((p) => [
      p,
      choices(p)?.filter((x) => x.includes("CORSIA")),
    ]),
  ),
});
for (const k of ["compliance", "accreditation"])
  test(29, "Labels_Certifications", "Omit unit " + k, (d) => delete d.unit[k]);
test(29, "Labels_Certifications", "Omit expiry and potential eligibility", (d) => {
  delete d.unit.accreditation[0].unit_level_accreditation_expiry_date;
  delete d.unit.compliance[0].unit_level_compliance_potential_eligibility;
});
const byID = Object.groupBy(fields, (f) => f.node["x-cdop-field-id"]);
const collisions = Object.entries(byID).filter(
  ([, rows]) => unique(rows.map((r) => r.path)).length > 1,
);
record(30, {
  distinctIDs: Object.keys(byID).length,
  distinctPaths: unique(fields.map((f) => f.path)).length,
  collisions,
  wrongPaths: fields
    .filter((f) => f.node["x-cdop-field-path"].replaceAll("[]", "") !== f.path)
    .map((f) => f.path),
});
record(31, {
  projectKeys: Object.fromEntries(
    ["Registry_Metadata", "Validation_Metadata", "Verification_Metadata"].map((pod) => [
      pod,
      fields
        .filter((f) => f.pod === pod && f.path.endsWith(".project_id"))
        .map((f) => [f.path, f.required]),
    ]),
  ),
});
registryTest(31, "Remove history project ID", (r) => delete r.project_id);
test(31, "Registry_Metadata", "Remove both project IDs", (d) => {
  delete d.registry.project_id;
  delete d.project_registry_history.project_id;
});
record(32, {
  ids: [reg + ".registry_id", reg + ".crediting_program_id", "registry.registry_id"].map(describe),
  sameRegistryList:
    JSON.stringify(choices(registry)) === JSON.stringify(choices(reg + ".registry_name")),
  sameProgramList:
    JSON.stringify(choices(program)) ===
    JSON.stringify(choices("methodology.details.crediting_program")),
  registryNames: choices(registry),
  programNames: choices(program),
});
registryTest(
  32,
  "Unknown registration name",
  (r) => (r.registrations[0].registry_name = "UNLISTED"),
);
registryTest(32, "Integer registry ID", (r) => (r.registrations[0].registry_id = 1));
record(33, {
  registration: required(reg),
  status: keys(history + ".status"),
  lastUpdatedFormat: paths[history + ".last_updated_at"].format,
});
registryTest(33, "Empty registrations", (r) => (r.registrations = []));
registryTest(33, "Two current registrations", (r) =>
  r.registrations.push({ ...r.registrations[0], registry_project_id: "SECOND", is_current: true }),
);
registryTest(
  33,
  "Exit before registration",
  (r) => (r.registrations[0].registry_exit_date = "1900-01-01"),
);
record(34, {
  validation: keys(validation),
  verification: keys(verification),
  issuanceLink: describe(issue + ".verification_id"),
});
validationTest(34, "Remove validation event ID", (r) => delete r.validation_id);
verificationTest(34, "Remove verification event ID", (r) => delete r.verification_id);
record(35, {
  validation: required(validation),
  verification: required(verification),
  teamRequired: required("vvb").includes("team_members_and_roles"),
});
validationTest(35, "Planned validation without final date", (v) => {
  v.validation_is_planned = true;
  v.status = [{ validation_status: "Not started", is_current: true }];
  delete v.validation_date;
});
verificationTest(35, "Pending audit without final date, quantity or report", (v) => {
  v.status = [
    {
      verification_audit_checkpoint_status: "Pending review (Audit currently in progress)",
      is_current: true,
    },
  ];
  delete v.verification_date;
  delete v.verified_quantity;
  delete v.verification_report_url;
});
record(36, {
  planned: describe(validation + ".validation_is_planned"),
  stages: choices(validation + ".validation_stages"),
  statuses: choices(validation + ".status.validation_status"),
});
validationTest(36, "Final report issued but status Not started", (v) => {
  v.validation_stages = ["Final validation report issued"];
  v.status = [{ validation_status: "Not started", is_current: true }];
});
const concept =
  /\.(current_crediting_period_(start_date|end_date|number)|validation_body_name|validation_type|verification_date|date_of_verification|verification_report_url|verification_buffer_pool_deduction_quantity|buffer_pool_deposits)$/;
record(37, {
  concepts: matching(concept).map((p) => ({
    path: p,
    id: node(p)["x-cdop-field-id"],
    pods: podsWith(p),
  })),
  validationTypes: unique(
    fields.filter((f) => f.path.endsWith(".validation_type")).map((f) => f.node.enum.join(", ")),
  ),
});
record(38, {
  scopes: choices("vvb.sectoral_scopes"),
  required: required("vvb").includes("sectoral_scopes"),
});
for (const scope of [
  "REDD+",
  "Improved forest management",
  "Peatland restoration",
  "Biochar",
  "Other engineered removals",
])
  test(38, "VVB", scope, (d) => (d.vvb.sectoral_scopes = [scope]));
record(39, {
  issuer: describe(verification + ".verification_credential_issuer_id"),
  credentialRequirements: required(verification).filter((k) =>
    /credential|signature|proof/.test(k),
  ),
});
verificationTest(39, "Omit all credential fields", (v) => {
  delete v.verification_credential_issuer_id;
  delete v.verification_cryptographic_proof_type;
  delete v.verification_digital_signature_payload;
});
verificationTest(
  39,
  "Use blank credential issuer",
  (v) => (v.verification_credential_issuer_id = ""),
);
record(40, {
  units: choices(verification + ".verification_quantity_uom"),
  deductions: matching(/^project\.verification\..*deduction/).map(describe),
  period: required(verification).filter((k) => k.includes("period")),
  cumulative: matching(/cumulative.*verif/),
});
verificationTest(40, "Negative quantity", (v) => (v.verified_quantity = -1));
verificationTest(
  40,
  "Uncertainty of 101 percent",
  (v) => (v.verification_uncertainty_deduction_margin = 101),
);
verificationTest(
  40,
  "End before start",
  (v) => (v.verification_reporting_period_end = "1900-01-01"),
);
verificationTest(
  40,
  "Carbon removal in MWh",
  (v) => (v.verification_quantity_uom = "MWh (Megawatt-hours)"),
);
test(40, "Verification_Metadata", "Duplicate verification ID", (d) =>
  d.project.verification.push({ ...d.project.verification[0] }),
);
const metadata = [
  "mutability",
  "public-private",
  "data-source",
  "cardinality",
  "pre-issuance-inclusion",
  "schema",
  "field-id",
  "field-path",
];
const mismatches = fields.filter(
  (f) => f.node["x-cdop-cardinality"].startsWith("1") !== f.required,
);
record(41, {
  missingAnnotations: fields
    .filter((f) => metadata.some((k) => !f.node["x-cdop-" + k]))
    .map((f) => f.path),
  currentFlags: fields
    .filter((f) => f.pod.endsWith("_Metadata") && f.path.endsWith("status.is_current"))
    .map((f) => [f.path, f.node["x-cdop-cardinality"], f.required]),
  contradictions: mismatches
    .filter((f) => f.pod === "Full_List")
    .map((f) => [f.path, f.node["x-cdop-cardinality"], f.required]),
  affectedPods: unique(mismatches.map((f) => f.pod)),
  checkpointLabels: choices(verification + ".status.verification_audit_checkpoint_status"),
});
record(42, {
  required: required("additionality"),
  approaches: choices("additionality.general_additionality_approaches_used"),
});
test(42, "Additionality", "Only project ID", (d) => (d.additionality = { project_id: "project" }));
test(42, "Additionality", "Empty project ID", (d) => (d.additionality.project_id = ""));
test(
  42,
  "Additionality",
  "Regulatory claim without supporting documentation",
  (d) =>
    (d.additionality = {
      project_id: "project",
      general_additionality_approaches_used: "Regulatory analysis",
      general_additionality_approaches_used_explanation: "Regulatory review",
      general_additionality_conclusion: "Additional",
      regulatory_additionality_exceeds_legal_requirements: true,
    }),
);
test(
  42,
  "Additionality",
  "Financial benchmark without calculations",
  (d) =>
    (d.additionality = {
      project_id: "project",
      general_additionality_approaches_used: "Financial additionality",
      general_additionality_approaches_used_explanation: "Benchmark",
      general_additionality_conclusion: "Additional",
      financial_additionality_financial_benchmark_approach: true,
    }),
);
test(
  42,
  "Additionality",
  "String in place of boolean",
  (d) => (d.additionality.financial_additionality_financial_benchmark_approach = "true"),
);

// The Markdown register owns the assessment. Every finding must have reproducible evidence.
const register = read("SCHEMA-FEEDBACK.md");
const sections = register.split(/^## CDOP-FB-/m).slice(1);
assert.equal(sections.length, 42);
assert.equal(Object.keys(evidence).length, sections.length);
// Group validation issues separately from status. Display them in register order.
const issues = new Map([
  [18, "An invalid report link passes"],
  [33, "A project can leave before it registers"],
  [35, "Pending audits require final results"],
  [36, "The status can be “Not started” after a final report"],
  [39, "An issuer is required even without a credential"],
  [40, "Negative quantities and reversed periods pass"],
  [41, "16 fields have conflicting instructions"],
]);
const findings = sections.map((section, index) => {
  const [, id, status, title] = /^(\d{3}) · (Resolved|Open|Partial) · (.+)/.exec(section);
  assert.equal(+id, index + 1);
  const result = /^\*\*V3 check, 14 December 2026\.\*\* (.+)/m.exec(section)?.[1];
  const action = /^\*\*Next step\.\*\* (.+)/m.exec(section)?.[1];
  const anchor = register.match(new RegExp('<a id="(cdop-fb-' + id + '-[^"]+)"'))?.[1];
  assert(result && anchor && evidence[+id]?.facts, id);
  assert.equal(Boolean(action), status !== "Resolved", id);
  const group = register.split("**" + status + " (")[1].split("\n**")[0];
  assert(group.includes("[" + id + " · " + title + "](#" + anchor + ")"), id);
  const review = status === "Resolved" ? undefined : issues.has(+id) ? "Bugs" : "Decisions";
  return { id: "CDOP-FB-" + id, status, review, title, result, action, anchor, ...evidence[+id] };
});
const counts = Object.fromEntries(
  ["Resolved", "Partial", "Open"].map((status) => [
    status,
    findings.filter((f) => f.status === status).length,
  ]),
);
const outstanding = counts.Partial + counts.Open;
const shortlist = [...issues].map(([id, label]) => {
  const finding = findings[id - 1];
  assert.equal(finding.review, "Bugs");
  return { finding, label };
});
const variations = findings.reduce((sum, f) => sum + f.tests.length, 0);
assert(
  register.includes(
    `${counts.Resolved} resolved · ${counts.Partial} partial · ${counts.Open} open`,
  ),
);
assert(
  register.includes(`The ${outstanding} outstanding`) &&
    register.includes(`tested ${variations} variations`),
);
const study = JSON.parse(read("apps/api/public/atlas/cad-trust/projects.json"));
assert.equal(study.version, pin.schema_version);
const projects = new Map(study.projects.map((p) => [p.key, p.title]));
const projectFindings = projectReview(study, validators);
const examplesByFinding = Object.fromEntries(
  Object.entries(projectExamples).map(([n, entries]) => {
    assert.equal(findings[n - 1].id, feedbackId(n));
    return [
      feedbackId(n),
      Object.entries(entries).map(([key, note]) => ({ key, title: projects.get(key), note })),
    ];
  }),
);
const report = {
  date: "2026-12-14",
  release: pin.ref,
  commit: pin.commit,
  examples: Object.keys(examples).length,
  variations,
  counts,
  outstanding,
  reviewGroups: {
    Bugs: "Validation issues identified in the v3 review.",
    Decisions: "Other outstanding items that need agreement about what to record or exchange.",
  },
  method:
    "Status is the reviewer’s assessment. Accepted means valid under the pinned schema, including deliberately invalid business cases. Each variation starts with the indicated published example. See the script for the exact changes.",
  findings,
  projectReview: {
    date: study.date,
    method:
      "Separate suggestions based on 12 public projects. Tests use controlled inputs against CDOP v3. Expectations are proposals for discussion. No original assessment has changed.",
    findings: projectFindings,
    examplesByFinding,
  },
};
const esc = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const docs = "https://cdop.rethinkcarbon.co.uk/docs/guides/schema-feedback";
// Keep the public explanation tied to the correct assessment and the actual test result.
assert.equal(Object.keys(explanations).length, findings.length);
const explanationFor = (f) => explanations[Number(f.id.slice(-3))];
function exampleRow(f, row) {
  let { actual, matches } = row;
  // A real acceptance can also illustrate a policy question with no agreed yes/no answer.
  if (row.acceptedTest) {
    assert(
      f.tests.some((t) => t.label === row.acceptedTest && t.accepted),
      f.id + " " + row.acceptedTest,
    );
  }
  if (row.test) {
    const runs = f.tests.filter((t) => t.label === row.test && (!row.pod || row.pod === t.pod));
    assert.equal(runs.length, 1, f.id + " cannot identify test " + row.test);
    assert(["Accept", "Reject"].includes(row.expected));
    actual = runs[0].accepted ? "Accepted" : "Rejected";
    matches = runs[0].accepted === (row.expected === "Accept");
  }
  assert(row.example && row.expected && actual && typeof matches === "boolean", f.id);
  return `<tr><th scope="row">${esc(row.example)}</th><td>${esc(row.expected)}</td>
<td class="${matches ? "match" : "gap"}"><div><span aria-hidden="true">${matches ? "✓" : "!"}</span><span class="sr-only">${matches ? "As expected" : "Different from expected"}. </span>${esc(actual)}</div></td></tr>`;
}
function projectLink(key) {
  assert(projects.has(key), key);
  return `<a href="cad-trust/projects.html#${key}">${esc(projects.get(key))} ↗</a>`;
}
function relatedExamples(f) {
  const entries = examplesByFinding[f.id] ?? [];
  const related = projectFindings.filter((t) => t.related.includes(f.id));
  if (!entries.length && !related.length) return "";
  return `<div class="related">
 ${entries.length ? `<strong>From the public projects</strong>${entries.map((e) => `<p>${projectLink(e.key)} · ${esc(e.note)}</p>`).join("")}` : ""}
 ${related.map((t) => `<p>Project finding · <a href="#${t.id}">${esc(t.title)}</a></p>`).join("")}
 </div>`;
}
function projectCard(f) {
  const examples = f.tests.slice(0, 3).map((t) =>
    exampleRow(f, {
      example: t.label,
      expected: t.expected,
      actual: t.accepted ? "Accepted" : "Rejected",
      matches: t.accepted === !t.expected.startsWith("Reject"),
    }),
  );
  return `<article class="proposal" id="${f.id}">
 <div class="meta"><a href="#${f.id}">${f.id}</a><span>For review</span><a class="back" href="#projects">↑ Four findings</a></div>
 <div><h2 id="${f.id}-title">${esc(f.title)}</h2>
 <h3>What did the projects show?</h3><p>${esc(f.observation)}</p>
 <p class="case-links">${f.cases.map(projectLink).join(" · ")}</p>
 <table aria-labelledby="${f.id}-title"><thead><tr><th scope="col">What we tested</th><th scope="col">Our proposal</th><th scope="col">What v3 does</th></tr></thead><tbody>${examples.join("")}</tbody></table>
 <h3>Why does it matter?</h3><p>${esc(f.impact)}</p>
 <div class="action"><h3>Question for the working group</h3><p>${esc(f.question)}</p></div>
 <div class="related"><strong>Related items from the original review</strong>
 ${f.related
   .map((id) => {
     const original = findings.find((x) => x.id === id);
     assert(original, id);
     return `<p><a href="#${id}">${id.slice(-3)} · ${esc(original.title)}</a> · ${original.status}</p>`;
   })
   .join("")}</div>
 <details class="technical"><summary>Technical evidence and test results</summary>
 <p>We ran ${f.tests.length} controlled tests against the ${esc(f.tests[0].pod.replaceAll("_", " "))} schema with format checks enabled. These inputs illustrate the rules. They are separate from the public project records.</p>
 <ul>${f.tests.map((t) => `<li><b>${t.accepted ? "Accepted" : "Rejected"}</b> · ${esc(t.label)}</li>`).join("")}</ul>
 <details><summary>Inputs and validation messages (JSON)</summary><pre>${esc(JSON.stringify(f.tests, null, 2))}</pre></details></details>
 </div></article>`;
}
function card(f) {
  const e = explanationFor(f);
  assert(e && e.title && e.problem && e.example && e.why && e.fixed && e.left, f.id);
  assert.equal(e.rows.length, 3, f.id);
  const heading = f.id + "-example";
  const allTrials = e.rows.every((row) => row.test);
  return `<article class="${f.status}" id="${f.id}" data-review="${f.review ?? ""}">
 <div class="meta"><a href="#${f.id}">${f.id}</a><span>${f.status}</span>
 <a class="back" href="#list">↑ Back to list</a></div>
 <div><h2 id="${f.id}-title">${esc(e.title)}</h2>
 <h3>What’s the problem?</h3><p>${esc(e.problem)}</p>
 <h3 id="${heading}">A real-world example</h3><p>${esc(e.example)}</p>
 <table aria-labelledby="${f.id}-title ${heading}"><thead><tr>
 <th scope="col">${allTrials ? "What we entered" : "What we checked"}</th>
 <th scope="col">What we’d expect</th><th scope="col">What v3 does</th>
 </tr></thead><tbody>${e.rows.map((row) => exampleRow(f, row)).join("")}</tbody></table>
 <h3>Why does it matter?</h3><p>${esc(e.why)}</p>
 <div class="outcome"><div><h3>What’s already been fixed?</h3><p>${esc(e.fixed)}</p></div>
 <div class="action"><h3>What remains outstanding?</h3><p>${esc(e.left)}</p></div></div>
 ${relatedExamples(f)}
 <details class="technical"><summary>Technical evidence${f.tests.length ? " and test results" : " and field definitions"}</summary>
 <h4>${esc(f.title)}</h4><p>${esc(f.result)}</p>
${f.action ? `<p><b>For discussion</b> &nbsp;${esc(f.action)}</p>` : ""}
 ${
   f.tests.length
     ? `<p>Each test starts with a published example and changes the detail described below. “Accepted” means the file passed the rules, even if the data was inconsistent.</p>
 <ul>${f.tests.map((t) => `<li><b>${t.accepted ? "Accepted" : "Rejected"}</b> · ${esc(t.label)} <small>(${esc(t.pod)})</small></li>`).join("")}</ul>`
     : "<p>We checked the published definitions and examples for this item.</p>"
 }
 <p><a href="${docs}#${f.anchor}">Original feedback and earlier checks ↗</a></p>
 <details><summary>Schema details (JSON)</summary><pre>${esc(JSON.stringify(f.facts, null, 2))}</pre></details></details>
 </div></article>`;
}
const filters = {
  All: findings.length,
  Bugs: shortlist.length,
  Decisions: outstanding - shortlist.length,
  Outstanding: outstanding,
  Open: counts.Open,
  Partial: counts.Partial,
  Resolved: counts.Resolved,
};
const labels = { Bugs: "Validation issues", Decisions: "For discussion" };
const html = `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>CDOP v3 feedback · Rethink Carbon</title><link rel="icon" href="data:,"><style>${read("apps/api/scripts/feedback.css")}</style><script src="feedback.js" defer></script></head>
<body id="top" data-hosted-demo="${new URL(docs).origin}"><main>
<nav aria-label="Feedback"><a href="/" id="home"><img src="rethink-logo-black.svg" width="101" height="20" alt="Rethink Carbon"><span>cdop.rethinkcarbon.co.uk</span></a><a href="review.html#feedback">Walkthrough</a><a href="${docs}">Feedback history ↗</a><a href="feedback.json" download>Download evidence (JSON)</a></nav>
<header><div>RETHINK CARBON &nbsp; / &nbsp; 14 DECEMBER 2026</div>
<h1>CDOP v3 feedback</h1>
<div class="switch" role="group" aria-label="Feedback collection"><a href="#all">Original review · ${findings.length}</a><a href="#projects">Project findings · ${projectFindings.length}</a></div>
<div class="original-summary"><p>${findings.length} items reviewed against <a href="https://github.com/${pin.repo}/releases/tag/${pin.ref}">${pin.ref}</a>. All 18 published examples passed. We also tested ${variations} variations and checked the field definitions.</p>
<div class="bar" aria-hidden="true">${Object.entries(counts)
  .map(([name, count]) => `<i class="${name}" style="flex:${count}"></i>`)
  .join("")}</div>
<div class="key">${Object.entries(counts)
  .map(([name, count]) => `<span class="${name}"><b>${count}</b> ${name.toLowerCase()}</span>`)
  .join("")}</div>
</div>
<p class="project-summary">Four questions from our <a href="cad-trust/projects.html">12 public project comparisons</a>. We’ve kept them separate from the original 42 items and their status counts.</p>
</header>
<p class="lead"><b>${outstanding} items still need work.</b> These include <a href="#bugs">${filters.Bugs} validation issues</a> and <a href="#decisions">${filters.Decisions} points for discussion</a>.</p>
<fieldset id="list"><legend>Choose which findings to show</legend>${Object.entries(filters)
  .map(
    ([name, count]) =>
      `<label><input type="radio" name="status" id="${name}" ${name === "All" ? "checked" : ""}>${labels[name] ?? name} · ${count}</label>`,
  )
  .join("")}</fieldset>
<section id="original" aria-label="Findings">
<div class="shortlist">
<h2>Validation issues by feedback number</h2>
<p>Choose an issue to see an example and the results of our checks.</p>
${shortlist.map(({ finding, label }) => `<a href="#${finding.id}"><b>${finding.id.slice(-3)}</b> ${esc(label)}</a>`).join("\n")}
</div>
<details class="index"><summary>Find an item by number or topic</summary>
<div>${findings.map((f) => `<a class="jump ${f.status}" href="#${f.id}" data-review="${f.review ?? ""}"><b>${f.id.slice(-3)}</b> ${esc(explanationFor(f).title)}</a>`).join("\n")}</div></details>
<p class="guide">These are illustrative examples. We compare what we’d expect with the v3 rules and test results. <strong>✓</strong> means they agree. <strong>!</strong> shows where they differ.</p>
${findings.map(card).join("\n")}</section>
<section id="projects" aria-label="Project findings">
<div class="shortlist"><h2>What we learnt from the projects</h2>
${projectFindings.map((f) => `<a href="#${f.id}"><b>${f.id.slice(-3)}</b> ${esc(f.title)}</a>`).join("")}</div>
<p class="guide">The tables compare our suggestions with CDOP v3.0.0. <strong>✓</strong> means the result matches the suggestion. <strong>!</strong> marks a difference. These are questions for the working group.</p>
${projectFindings.map(projectCard).join("")}
<a href="#all">Return to the original 42 items ↑</a></section>
<footer><a class="original-top" href="#top">Back to the top ↑</a><a class="projects-top" href="#projects">Back to the top ↑</a> · <a href="https://github.com/Rethink-Carbon/cdop-reference-api/blob/main/apps/api/scripts/audit-feedback.mjs">Review script ↗</a></footer></main></body></html>
`;
for (const [name, content] of Object.entries({
  "feedback.json": JSON.stringify(report, null, 2) + "\n",
  "feedback.html": html.replace(/[ \t]+$/gm, ""),
})) {
  const file = "apps/api/public/atlas/" + name;
  if (process.argv.includes("--check"))
    assert(
      read(file) === content,
      "Stale " + name + ". Review the changes and run pnpm feedback:review.",
    );
  else writeFileSync(new URL(file, root), content);
}
console.log({ release: pin.ref, examples: report.examples, variations, counts, outstanding });
