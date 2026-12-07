import { POD_NAMES, loadSchema, type PodName, type JsonSchema } from "@cdop/schemas";
import { describe, expect, it } from "vitest";
import { buildPodDocument, validateDocument } from "../src/domain/projection/cdop.js";
import { contextFromDataset } from "../src/domain/projection/context.js";
import { explainConformance } from "../src/http/conformance.js";
import { generateDataset, type Counts } from "../src/seed/generate.js";
const counts: Counts = { wcc: 40, pc: 30, vcs: 30, gs4gg: 8, acr: 8, "plan-vivo": 6, puro: 4 };
const ds = generateDataset({ seed: "2026", counts });
const ctx = contextFromDataset(ds, "https://cdop.example");
const KNOWN = [
  "CDOP-FB-005",
  "CDOP-FB-028",
  "CDOP-FB-029",
  "CDOP-FB-035",
  "CDOP-FB-039",
  "CDOP-FB-042",
];
const CLEAN: PodName[] = [
  "location-details",
  "disclosures",
  "issuances",
  "crediting-period",
  "estimations",
  "co-benefits",
  "durability-permanence",
  "project-finance",
  "project-approach-details",
  "unit-description",
];
function unknownFields(value: unknown, schema: JsonSchema, path = ""): string[] {
  if (Array.isArray(value))
    return value.flatMap((v, i) => unknownFields(v, schema.items ?? {}, `${path}/${i}`));
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, v]) =>
    schema.properties?.[key]
      ? unknownFields(v, schema.properties[key], `${path}/${key}`)
      : [`${path}/${key}`],
  );
}
describe.each([false, true])("v3 conformance across seven standards, strict=%s", (strict) => {
  const results = ds.projects.flatMap((p) =>
    POD_NAMES.filter((pod) => !(pod === "verification-metadata" && !p.verifications.length)).map(
      (pod) => {
        const result = buildPodDocument(p, ctx, pod, { strict });
        const validation = validateDocument(pod, result.document);
        return {
          p,
          pod,
          result,
          validation,
          conformance: explainConformance(validation, result.missing),
        };
      },
    ),
  );
  it("covers all 18 pods and all standards with no undeclared output fields", () => {
    expect(new Set(results.map((r) => r.p.standard_id)).size).toBe(7);
    expect(new Set(results.map((r) => r.pod)).size).toBe(18);
    for (const r of results)
      expect(unknownFields(r.result.document, loadSchema(r.pod)), `${r.p.id} ${r.pod}`).toEqual([]);
  });
  it("explains every failure with a recorded schema limitation", () => {
    expect(
      results.flatMap((r) =>
        r.conformance.unexplained.map((e) => `${r.p.id} ${r.pod}: ${e.instancePath} ${e.message}`),
      ),
    ).toEqual([]);
    for (const r of results) for (const ref of r.conformance.refs) expect(KNOWN).toContain(ref);
  });
  if (strict)
    it("validates clean pods, including UK project and unit descriptions", () => {
      expect(
        results
          .filter((r) => CLEAN.includes(r.pod) && !r.validation.valid)
          .map((r) => `${r.p.id} ${r.pod}`),
      ).toEqual([]);
    });
  it("reports missing additionality evidence instead of fabricating an assessment", () => {
    for (const r of results.filter((r) => r.pod === "additionality")) {
      expect(r.validation.valid).toBe(false);
      expect(r.conformance.refs).toEqual(["CDOP-FB-042"]);
      expect(r.result.placeholders).toEqual([]);
      expect(r.result.document.additionality).toMatchObject({ project_id: r.p.project_identifier });
      expect(r.result.document.additionality).not.toHaveProperty(
        "general_additionality_conclusion",
      );
    }
  });
});
describe("v3 semantic projections", () => {
  it("preserves global identity when the native registry identifier changes", () => {
    const p = structuredClone(ds.projects[0]);
    if (!p) throw new Error("fixture missing");
    const before = buildPodDocument(p, ctx, "full-list").document;
    p.native_project_id = "00042";
    const after = buildPodDocument(p, ctx, "full-list").document;
    expect(after.project).toHaveProperty("project_id", p.project_identifier);
    expect(after.project).not.toHaveProperty("project_id_type");
    expect(after.project_registry_history).toHaveProperty(
      "registrations.0.registry_project_id",
      "00042",
    );
    for (const key of [
      "project",
      "registry",
      "issuance",
      "crediting_program",
      "methodology",
      "methodology_version",
      "project_methodology_history",
      "additionality",
    ]) {
      expect(after[key]).toHaveProperty("project_id", p.project_identifier);
      expect(before[key]).toHaveProperty("project_id", p.project_identifier);
    }
  });
  it("keeps every audit event intact and issuance joins resolve to verification IDs", () => {
    for (const p of ds.projects) {
      const full = buildPodDocument(p, ctx, "full-list").document as {
        project: { validation: Record<string, unknown>[]; verification: Record<string, unknown>[] };
        issuance: { issuance: Record<string, unknown>[] };
      };
      expect(full.project.validation.map((v) => v.validation_id)).toEqual(
        [...p.validations].sort((a, b) => a.sequence - b.sequence).map((v) => v.id),
      );
      expect(full.project.verification.map((v) => v.verification_id)).toEqual(
        [...p.verifications].sort((a, b) => a.sequence - b.sequence).map((v) => v.id),
      );
      for (const issuance of full.issuance.issuance)
        if (issuance.verification_id)
          expect(
            full.project.verification.some((v) => v.verification_id === issuance.verification_id),
          ).toBe(true);
      for (const v of p.verifications) {
        const selected = buildPodDocument(p, ctx, "verification-metadata", { verificationId: v.id })
          .document as { project: { verification: Record<string, unknown>[] } };
        expect(selected.project.verification).toHaveLength(1);
        expect(selected.project.verification[0]?.verification_id).toBe(v.id);
        if (v.status === "completed")
          expect(selected.project.verification[0]?.verified_quantity).toBeCloseTo(
            (v.gross_verified_quantity ?? 0) -
              v.leakage_deduction -
              v.buffer_deduction -
              v.uncertainty_deduction,
            2,
          );
        else {
          expect(selected.project.verification[0]).not.toHaveProperty("verified_quantity");
          expect(selected.project.verification[0]).not.toHaveProperty("verification_date");
        }
      }
    }
  });
  it("does not substitute a listing date for an unknown registration date", () => {
    const p = structuredClone(ds.projects[0]);
    if (!p) throw new Error("fixture missing");
    delete p.registered_on;
    const r = buildPodDocument(p, ctx, "registry-metadata", { strict: true });
    expect(r.document.project_registry_history).not.toHaveProperty(
      "registrations.0.registration_date",
    );
    expect(
      explainConformance(validateDocument("registry-metadata", r.document), r.missing).refs,
    ).toContain("CDOP-FB-035");
    expect(r.document.project_registry_history).not.toHaveProperty("last_updated_at");
  });
  it("uses the selected estimate's string ID and matching status and validation join", () => {
    for (const p of ds.projects) {
      const e = p.estimations.find((e) => e.is_current) ?? p.estimations.at(-1);
      if (!e) continue;
      const r = buildPodDocument(p, ctx, "estimations").document as {
        estimations: Record<string, unknown>;
      };
      expect(r.estimations.estimation_id).toBe(e.id);
      expect(r.estimations.estimation_project_id).toBe(p.project_identifier);
      expect(r.estimations.validation_id).toBe(e.validated_by_validation_event_id);
      expect(r.estimations.status).toHaveLength(1);
      expect(r.estimations).not.toHaveProperty("estimation_event.0.estimation_id");
    }
  });
  it("separates unit accreditation from compliance without inventing labels", () => {
    const big = generateDataset({ seed: "2026", counts: { vcs: 120 } }),
      context = contextFromDataset(big, "https://cdop.example");
    let labelled = 0;
    for (const p of big.projects)
      for (const b of p.blocks.filter((b) => b.labels.length)) {
        const r = buildPodDocument(p, context, "labels-certifications", {
          unitId: b.id,
          strict: true,
        }).document as {
          unit: { accreditation: Record<string, unknown>[]; compliance: Record<string, unknown>[] };
        };
        expect(r.unit.accreditation.length).toBe(b.labels.filter((l) => l === "ccp").length);
        expect(r.unit.accreditation.length + r.unit.compliance.length).toBe(b.labels.length);
        for (const row of r.unit.compliance) {
          expect(row).not.toHaveProperty("unit_level_accreditation");
          expect(row.unit_level_compliance_eligibility).toMatch(/^CORSIA .* scope /);
        }
        labelled++;
      }
    expect(labelled).toBeGreaterThan(0);
  });
  it("carries standard accreditation at the v3 path in both Full List and Labels", () => {
    let n = 0;
    for (const p of ds.projects) {
      const full = buildPodDocument(p, ctx, "full-list").document as {
        standard: Record<string, unknown>;
      };
      const labels = buildPodDocument(p, ctx, "labels-certifications").document as {
        standard: Record<string, unknown>;
      };
      expect(labels.standard.carbon_standard_level_accreditation).toBe(
        full.standard.carbon_standard_level_accreditation,
      );
      if (full.standard.carbon_standard_level_accreditation) n++;
    }
    expect(n).toBeGreaterThan(0);
  });
});
