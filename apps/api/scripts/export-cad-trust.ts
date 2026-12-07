import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { Ajv2020 } from "ajv/dist/2020.js";
import { mapDashboardProject, STATUS_RULES } from "./cad-trust-mapping.js";

const root = new URL("../../../examples/cad-trust/0.1.0/", import.meta.url);
const json = async <T>(name: string): Promise<T> =>
  JSON.parse(await readFile(new URL(name, root), "utf8")) as T;
const manifest = await json<{ files: Record<string, string>; cdopCommit: string }>("manifest.json");
for (const [name, hash] of Object.entries(manifest.files)) {
  assert.equal(
    createHash("sha256")
      .update(await readFile(new URL(name, root)))
      .digest("hex"),
    hash,
    `Evidence changed: ${name}`,
  );
}
const schemaBytes = await readFile(
  new URL(
    "../../../packages/cdop-schemas/schemas/v2/Project_Approach_Details.schema.json",
    import.meta.url,
  ),
);
const upstream = JSON.parse(
  await readFile(
    new URL("../../../packages/cdop-schemas/UPSTREAM-V2.json", import.meta.url),
    "utf8",
  ),
) as { commit: string; files: Record<string, string> };
assert.equal(upstream.commit, manifest.cdopCommit);
assert.equal(
  createHash("sha256").update(schemaBytes).digest("hex"),
  upstream.files["schemas/v2/Project_Approach_Details.schema.json"],
);
const schema = JSON.parse(schemaBytes.toString()) as {
  properties: {
    project: {
      properties: Record<string, object> & {
        status: { items: { properties: { project_status: { enum: string[] } } } };
      };
    };
  };
};
const properties = schema.properties.project.properties;
const dictionary = await json<{ ranges: Record<string, { value: string }[]> }>(
  "evidence/dictionary-extract.json",
);
const picklist = dictionary.ranges["Picklist Values!D10:D18"];
assert(picklist, "Missing pinned dictionary picklist");
assert.deepEqual(
  picklist.map((r: { value: string }) => r.value),
  STATUS_RULES.map((r) => r.source),
);
for (const rule of STATUS_RULES) {
  if (rule.target)
    assert(properties.status.items.properties.project_status.enum.includes(rule.target));
}
const mapped = mapDashboardProject(
  await json<Record<string, unknown>>("evidence/dashboard-project.json"),
);
const ajv = new Ajv2020({ strict: false, allErrors: true });
// Compile the unchanged upstream definitions, not a relaxed full-project schema.
const checks = Object.entries(mapped.fragment.project).map(([field, value]) => {
  const definition = properties[field];
  assert(definition, `Missing upstream definition: ${field}`);
  const validate = ajv.compile(definition);
  return { field: `project.${field}`, valid: validate(value), errors: validate.errors };
});
assert(checks.length > 0 && checks.every((check) => check.valid));
assert.equal(mapped.issues.length, 0, "The worked example must have no unresolved mapping issues.");
const outputs = {
  "cdop-fragment.json": mapped.fragment,
  "mapping-report.json": {
    ...mapped,
    validation: {
      scope:
        "Only emitted fields against unchanged upstream property definitions. Not full-document conformance or semantic endorsement.",
      checks,
    },
    sourceManifest: "manifest.json",
  },
  "status-mapping.json": STATUS_RULES,
};
for (const [name, value] of Object.entries(outputs)) {
  const text = JSON.stringify(value, null, 2) + "\n";
  if (process.argv.includes("--check"))
    assert.equal(await readFile(new URL(name, root), "utf8"), text, `Stale output: ${name}`);
  else await writeFile(new URL(name, root), text);
}
console.log(
  `CAD Trust example ${process.argv.includes("--check") ? "verified" : "exported"}: evidence hashes, schema pin, nine status rules and ${checks.length} field checks.`,
);
