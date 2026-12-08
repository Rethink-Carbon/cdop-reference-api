import { describe, expect, it } from "vitest";
import { POD_NAMES, loadSchema, type JsonSchema } from "@cdop/schemas";
import { generateDataset } from "../src/seed/generate.js";
import { contextFromDataset } from "../src/domain/projection/context.js";
import { buildPodDocument, validateDocument } from "../src/domain/projection/cdop.js";
const ds = generateDataset({ seed: "2026" }),
  ctx = contextFromDataset(ds, "https://cdop.example");
function undeclared(v: unknown, s: JsonSchema): void {
  if (Array.isArray(v)) {
    v.forEach((x) => undeclared(x, s.items ?? {}));
    return;
  }
  if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      expect(s.properties?.[k], k).toBeDefined();
      undeclared(x, s.properties?.[k] ?? {});
    }
}
function at(v: unknown, path: string): unknown {
  return path
    .split("/")
    .slice(1)
    .reduce<unknown>(
      (o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined),
      v,
    );
}
describe("labelled synthetic v3 completion", () => {
  it("validates all 370 projects across all applicable pods, both modes, without undeclared fields", () => {
    expect(ds.projects).toHaveLength(370);
    expect(new Set(ds.projects.map((p) => p.standard_id)).size).toBe(7);
    const failures: string[] = [];
    for (const p of ds.projects)
      for (const pod of POD_NAMES) {
        if (pod === "verification-metadata" && !p.verifications.length) continue;
        for (const strict of [false, true]) {
          const r = buildPodDocument(p, ctx, pod, { strict, exampleData: true });
          const v = validateDocument(pod, r.document);
          if (!v.valid)
            failures.push(JSON.stringify({ project: p.id, pod, strict, errors: v.errors }));
        }
      }
    expect(failures).toEqual([]);
    for (const pod of POD_NAMES)
      undeclared(
        buildPodDocument(ds.projects[0] as (typeof ds.projects)[number], ctx, pod, {
          exampleData: true,
        }).document,
        loadSchema(pod),
      );
  }, 60000);
  it("validates every unit block and individually selected verification", () => {
    const failures: string[] = [];
    for (const p of ds.projects) {
      for (const b of p.blocks)
        for (const pod of ["unit-description", "full-list"] as const) {
          const r = buildPodDocument(p, ctx, pod, { unitId: b.id, exampleData: true });
          if (!validateDocument(pod, r.document).valid) failures.push(`${b.id}:${pod}`);
        }
      for (const v of p.verifications) {
        const r = buildPodDocument(p, ctx, "verification-metadata", {
          verificationId: v.id,
          exampleData: true,
        });
        expect(validateDocument("verification-metadata", r.document).valid).toBe(true);
      }
    }
    expect(failures).toEqual([]);
  }, 60000);
  it("maps legacy persisted unit statuses from canonical history without a reseed", () => {
    const p = structuredClone(
      ds.projects.find((p) =>
        p.blocks.some((b) => b.history.length),
      ) as (typeof ds.projects)[number],
    );
    const b = p.blocks.find((b) => b.history.length) as (typeof p.blocks)[number];
    const history = b.history[0] as (typeof b.history)[number];
    for (const [state, reason, legacy, expected] of [
      ["buffer", undefined, "Deposited Released", "Deposited"],
      ["on_hold", "accepted_pending_payment", "Accepted Pending Payment", "Pending Payment"],
    ] as const) {
      history.to_state = state;
      if (reason) history.reason = reason;
      else delete history.reason;
      history.cdop_status = legacy;
      const result = buildPodDocument(p, ctx, "unit-description", {
        unitId: b.id,
        exampleData: true,
      });
      expect(validateDocument("unit-description", result.document).valid).toBe(true);
      expect(at(result.document, "/unit/status/0/status")).toBe(expected);
      expect(history.cdop_status).toBe(legacy);
    }
  });
  it("accounts for every added value, preserves original facts and leaves raw exports incomplete", () => {
    for (const p of ds.projects) {
      const raw = buildPodDocument(p, ctx, "full-list");
      const before = structuredClone(raw.document);
      const filled = buildPodDocument(p, ctx, "full-list", { exampleData: true });
      const restored = structuredClone(filled.document);
      expect(filled.exampleData?.classification).toBe("synthetic");
      expect(filled.exampleData?.warning).toContain("not evidence");
      for (const a of filled.exampleData?.additions ?? []) {
        expect(at(raw.document, a.path)).toBeUndefined();
        expect(at(filled.document, a.path)).toEqual(a.value);
        const keys = a.path.split("/").slice(1);
        const last = keys.pop() as string;
        const parent = keys.reduce<unknown>(
          (o, k) => (o as Record<string, unknown>)[k],
          restored,
        ) as Record<string, unknown>;
        delete parent[last];
      }
      expect(restored).toEqual(raw.document);
      expect(raw.document).toEqual(before);
      expect(validateDocument("full-list", raw.document).valid).toBe(false);
      expect(filled.document.additionality).toHaveProperty(
        "general_additionality_conclusion",
        expect.stringContaining("SYNTHETIC EXAMPLE"),
      );
    }
  });
});
