import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";
import { validatePayload } from "@cdop/schemas";
import { mapDashboardProject, STATUS_RULES } from "../scripts/cad-trust-mapping.js";

const source = {
  id: "0001",
  standard: "Registry A",
  warehouseProjectId: "warehouse-id",
  status: "Registered",
  statusDate: "2024-10-07T15:29:44.000Z",
};
const schema = JSON.parse(
  readFileSync(
    new URL(
      "../../../packages/cdop-schemas/schemas/v2/Project_Approach_Details.schema.json",
      import.meta.url,
    ),
    "utf8",
  ),
) as { properties: { project: { properties: { status: object } } } };
const ajv = new Ajv2020({ strict: false });
const validateStatus = ajv.compile(schema.properties.project.properties.status);
describe("proposed CAD Trust mapping", () => {
  it("uses the actual schema boundary: valid status, invalid missing current flag, invalid full document", () => {
    const result = mapDashboardProject(source);
    expect(validateStatus(result.fragment.project.status)).toBe(true);
    expect(validateStatus([{ project_status: "Registered" }])).toBe(false);
    expect(validateStatus([{ project_status: "Verified", is_current: true }])).toBe(false);
    expect(validatePayload("project-approach-details", result.fragment).valid).toBe(false);
  });
  it("preserves identifier text, context and source evidence without mutating input", () => {
    const original = structuredClone(source);
    const result = mapDashboardProject(source);
    expect(result.fragment.project.project_id).toBe("0001");
    expect(result.fragment.project.project_id_type).toBe("current registry project id");
    expect(result.source).toEqual(original);
    result.source.standard = "changed";
    expect(source).toEqual(original);
    expect(result.fragment.project).not.toHaveProperty("project_status_updated_at");
    expect(result.fragment.project).not.toHaveProperty("warehouseProjectId");
  });
  it.each(["Listed", "Registered", "Validated", "Completed", "Withdrawn", "Inactive", "Rejected"])(
    "preserves %s without canonical lifecycle translation",
    (status) => {
      expect(mapDashboardProject({ ...source, status }).fragment.project.status).toEqual([
        { project_status: status, is_current: true },
      ]);
    },
  );
  it.each(["Verified", "Certified", "Authorized", "unknown", "registered", "", null, undefined])(
    "leaves ambiguous or unsupported status %s unmapped and recoverable",
    (status) => {
      const result = mapDashboardProject({ ...source, status });
      expect(result.fragment.project).not.toHaveProperty("status");
      expect(result.source.status).toBe(status);
      expect(result.issues.length).toBeGreaterThan(0);
    },
  );
  it.each([{ id: undefined }, { id: "" }, { id: 1 }, { standard: "" }, { standard: undefined }])(
    "does not fabricate identity for incomplete input %j",
    (override) => {
      const result = mapDashboardProject({ ...source, ...override });
      expect(result.fragment.project).not.toHaveProperty("project_id");
      expect(result.issues.length).toBeGreaterThan(0);
    },
  );
  it("keeps identical local IDs in different registries distinguishable in the envelope", () => {
    const a = mapDashboardProject(source);
    const b = mapDashboardProject({ ...source, standard: "Registry B" });
    expect(a.source.standard).not.toBe(b.source.standard);
    expect(a.fragment.project.project_id).toBe(b.fragment.project.project_id);
  });
  it("does not invent dates and declares all nine dictionary statuses", () => {
    const result = mapDashboardProject({ id: "1", standard: "A", status: "Registered" });
    expect(result.source).not.toHaveProperty("statusDate");
    expect(STATUS_RULES).toHaveLength(9);
  });
});
