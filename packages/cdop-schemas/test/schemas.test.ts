import { describe, expect, it } from "vitest";
import {
  POD_NAMES,
  POD_ROUND,
  buildFieldRegistry,
  enumValues,
  lintSchemas,
  loadExample,
  loadSchema,
  loadUpstream,
  schemaVersionLabel,
  validatePayload,
  vendoredSchemaPath,
  schemaSource,
} from "../src/index.js";
import { verifyVendored } from "../src/sync.js";

describe("published CDOP v3 schemas", () => {
  it("serves all 18 pods from one release with verifiable hashes", async () => {
    expect(POD_NAMES).toHaveLength(18);
    expect(loadUpstream().ref).toBe("v3.0.0");
    expect(loadUpstream().commit).toBe("380aa0eac27876405efde5eac9d52b1408c62182");
    expect(Object.keys(loadUpstream().files)).toHaveLength(36);
    expect(await verifyVendored()).toEqual({ ok: true, mismatches: [] });
    for (const pod of POD_NAMES) {
      expect(loadSchema(pod).$schema).toContain("2020-12");
      expect(loadSchema(pod).$id).toContain("/v3.0.0/");
      expect(schemaSource(pod)).toBe(1);
      expect(POD_ROUND[pod]).toBe(1);
      expect(vendoredSchemaPath(pod)).toMatch(/^schemas\/v3\//);
      expect(schemaVersionLabel(pod)).toBe("3.0.0+380aa0e");
    }
  });
  it("validates every published example", () => {
    for (const pod of POD_NAMES)
      expect(validatePayload(pod, loadExample(pod)).errors, pod).toEqual([]);
  });
  it("exposes v3 enums and explicit entity joins", () => {
    expect(enumValues("unit.descriptor[].type")).toEqual(
      expect.arrayContaining(["WCU", "PCU", "VER", "CER"]),
    );
    expect(enumValues("unit.descriptor[].type")).not.toContain("VER, CER");
    expect(enumValues("crediting_program.crediting_program[].crediting_program_name")).toContain(
      "Woodland Carbon Code",
    );
    expect(buildFieldRegistry().find((f) => f.path === "issuance.project_id")?.references).toBe(
      "project.project_id",
    );
    expect(buildFieldRegistry().find((f) => f.path === "project.project_id_type")).toBeUndefined();
  });
  it("requires additionality assessment fields without inferring a conclusion", () => {
    const result = validatePayload("additionality", {
      additionality: { project_id: "urn:test:project" },
    });
    expect(result.valid).toBe(false);
    expect(result.errors.map((e) => e.params.missingProperty).sort()).toEqual([
      "general_additionality_approaches_used",
      "general_additionality_approaches_used_explanation",
      "general_additionality_conclusion",
    ]);
    const example = structuredClone(loadExample("additionality")) as {
      additionality: Record<string, unknown>;
    };
    example.additionality.common_practice_first_of_kind = "yes";
    expect(validatePayload("additionality", example).valid).toBe(false);
  });
  it("has no malformed generated property names", () => {
    expect(lintSchemas().filter((f) => ["key-format", "key-mangled"].includes(f.rule))).toEqual([]);
  });
});
