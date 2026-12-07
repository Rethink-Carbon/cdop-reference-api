// Offline release review. Run with --check to verify the committed findings without writes.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const root = new URL("../../../", import.meta.url);
const upstream = "examples/upstream/v3.0.0/";
const read = (path) => readFileSync(new URL(path, root), "utf8");
const json = (path) => JSON.parse(read(path));
const manifest = json(upstream + "manifest.json");
for (const [path, hash] of Object.entries(manifest.files))
  assert.equal(
    createHash("sha256")
      .update(read(upstream + path))
      .digest("hex"),
    hash,
    path,
  );
const schema = (name) => json(`${upstream}json_schema/${name}.schema.json`);
const exampleName = (name) =>
  name === "Project_Approach_Details" ? "project_approach_and_details" : name.toLowerCase();
const example = (name) => json(`${upstream}examples/${exampleName(name)}.json`);
const compile = (s) => {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  return ajv.compile(s);
};
function result(validate, data) {
  return { valid: validate(data), errors: globalThis.structuredClone(validate.errors ?? []) };
}
// These upstream schemas use properties/items, not applicators. Fail if that changes.
function unknownFields(s, value, at = "") {
  for (const key of ["$ref", "allOf", "anyOf", "oneOf", "patternProperties"])
    assert(!(key in s), `Unsupported coverage construct: ${key} at ${at}`);
  if (Array.isArray(value))
    return value.flatMap((v, i) => unknownFields(s.items ?? {}, v, `${at}/${i}`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, v]) =>
    s.properties?.[key] ? unknownFields(s.properties[key], v, `${at}/${key}`) : [`${at}/${key}`],
  );
}
const names = readdirSync(new URL(upstream + "json_schema/", root))
  .map((n) => n.replace(".schema.json", ""))
  .sort();
const report = {
  reviewed_on: "2026-12-07",
  release: manifest.release,
  commit: manifest.commit,
  served_release: "3.0.0",
  examples: [],
  previous_examples: [],
  probes: {},
};
for (const name of names) {
  const s = schema(name),
    data = example(name),
    validate = compile(s);
  const finding = {
    schema: name,
    ...result(validate, data),
    undeclared_paths: unknownFields(s, data),
  };
  assert(
    finding.valid && finding.undeclared_paths.length === 0,
    `Upstream example regression: ${name}`,
  );
  report.examples.push(finding);
  if (
    manifest.files[`examples/${exampleName(name)}.json`] &&
    ![
      "Additionality",
      "Methodology_Metadata",
      "Registry_Metadata",
      "Validation_Metadata",
      "Verification_Metadata",
      "VVB",
    ].includes(name)
  ) {
    const old = json(`packages/cdop-schemas/examples/v2/${exampleName(name)}.json`);
    report.previous_examples.push({
      schema: name,
      ...result(validate, old),
      undeclared_paths: unknownFields(s, old),
    });
  }
}
function probe(name, pod, change) {
  const data = example(pod);
  change(data);
  report.probes[name] = result(compile(schema(pod)), data);
}
probe("registry_empty_registrations", "Registry_Metadata", (d) => {
  d.project_registry_history.registrations = [];
});
probe("registry_two_current", "Registry_Metadata", (d) => {
  const rows = d.project_registry_history.registrations;
  rows[0].is_current = true;
  rows.push({ ...rows[0], registry_project_id: "SECOND", is_current: true });
});
probe("registry_reversed_dates", "Registry_Metadata", (d) => {
  d.project_registry_history.registrations[0].registry_exit_date = "1900-01-01";
});
probe("registry_aci_name", "Registry_Metadata", (d) => {
  d.registry.registry_name = "Asia Carbon Institute";
  d.project_registry_history.registrations[0].registry_name = "Asia Carbon Institute";
});
probe("verification_pending_without_outcomes", "Verification_Metadata", (d) => {
  const row = d.project.verification[0];
  row.status = [
    {
      verification_audit_checkpoint_status: "Pending review (Audit currently in progress)",
      is_current: true,
    },
  ];
  for (const key of ["verification_date", "verified_quantity", "verification_report_url"])
    delete row[key];
});
probe("verification_negative_quantity", "Verification_Metadata", (d) => {
  d.project.verification[0].verified_quantity = -1;
});
probe("verification_invalid_url", "Verification_Metadata", (d) => {
  d.project.verification[0].verification_report_url = ["not a URL"];
});
probe("verification_duplicate_id", "Verification_Metadata", (d) => {
  d.project.verification.push(globalThis.structuredClone(d.project.verification[0]));
});
probe("verification_without_credentials", "Verification_Metadata", (d) => {
  for (const row of d.project.verification)
    for (const key of [
      "verification_credential_issuer_id",
      "verification_cryptographic_proof_type",
      "verification_digital_signature_payload",
    ])
      delete row[key];
});
const full = schema("Full_List").properties;
report.contract = {
  project_id_definition: full.project.properties.project_id.description,
  project_id_type_removed: !("project_id_type" in full.project.properties),
  verification_path: "project.verification[]",
  verification_required: full.project.properties.verification.items.required,
  registration_required: full.project_registry_history.properties.registrations.items.required,
  project_status_fields: Object.keys(full.project.properties.status.items.properties),
  registry_status_fields: Object.keys(
    full.project_registry_history.properties.status.items.properties,
  ),
  verification_status_fields: Object.keys(
    full.project.properties.verification.items.properties.status.items.properties,
  ),
  unit_types: full.unit.properties.descriptor.items.properties.type.enum,
  crediting_programs:
    full.crediting_program.properties.crediting_program.items.properties.crediting_program_name
      .enum,
};

// Reuse the historical source observation, but never reinterpret its local ID as a global ID.
const sourcePath = "examples/cad-trust/0.1.0/evidence/dashboard-project.json";
const source = json(sourcePath);
assert(typeof source.id === "string" && source.id.trim());
assert.equal(source.status, "Registered");
const fragment = {
  project: { status: [{ project_status: source.status, is_current: true }] },
  project_registry_history: { registrations: [{ registry_project_id: source.id }] },
};
const fieldChecks = [
  {
    path: "project.status",
    ...result(compile(full.project.properties.status), fragment.project.status),
  },
  {
    path: "project_registry_history.registrations[].registry_project_id",
    ...result(
      compile(
        full.project_registry_history.properties.registrations.items.properties.registry_project_id,
      ),
      source.id,
    ),
  },
];
assert(fieldChecks.every((c) => c.valid));
const mapping = {
  mappingVersion: "0.2.0",
  reviewStatus: "proposed for review",
  cdopRelease: manifest.release,
  cdopCommit: manifest.commit,
  sourcePath,
  sourceSha256: createHash("sha256").update(read(sourcePath)).digest("hex"),
  sourceCapturedOn: "2026-11-24",
  reviewedOn: "2026-12-07",
  source,
  fragment,
  fieldChecks,
  validationScope:
    "Emitted fields only; incomplete registration and project, not a conformant full document.",
  unresolved: [
    "No globally unique CDOP project ID is established by this source. Neither registry ID 1 nor the CAD Trust warehouse ID is substituted.",
    "Asia Carbon Institute is absent from the v3 registry-name enum; registry_id and crediting_program_id are not established. The registration fragment is incomplete.",
    "Project status still has no status timestamp. Preserve statusDate in the source; do not substitute registration_date or last_updated_at.",
    "Verified and Certified remain unmapped. The seven same-name status correspondences from 0.1.0 remain proposals, not agreed equivalences.",
    "This remains a dashboard v1 observation, not a confirmed CAD Trust v2 response.",
  ],
};
assert.equal(
  full.project_registry_history.properties.registrations.items.properties.registry_name.enum.includes(
    source.standard,
  ),
  false,
);
assert.equal(
  full.project.properties.status.items.properties.project_status.enum.includes("Certified"),
  false,
);
assert.equal(
  full.project.properties.status.items.properties.project_status.enum.includes("Verified"),
  false,
);
const outputs = {
  "docs/reviews/v3-2026-12-07.json": report,
  "examples/cad-trust/0.2.0/cdop-fragment.json": fragment,
  "examples/cad-trust/0.2.0/mapping-report.json": mapping,
};
for (const [path, data] of Object.entries(outputs)) {
  const text = JSON.stringify(data, null, 2) + "\n";
  if (process.argv.includes("--check")) assert.equal(read(path), text, `Stale output: ${path}`);
  else {
    mkdirSync(new URL(".", new URL(path, root)), { recursive: true });
    writeFileSync(new URL(path, root), text);
  }
}
console.log(
  `Verified ${names.length} v3 examples, ${Object.keys(report.probes).length} feedback probes, source hashes and v3 CAD Trust field checks.`,
);
