/** Explicit, opt-in completion for this synthetic reference demo. Never applied to source mappings. */
import { loadSchema, type JsonSchema, type PodName } from "@cdop/schemas";
import type { ProjectAggregate } from "../../seed/aggregate.js";
export const EXAMPLE_PROFILE = "synthetic-v3-1";
export const EXAMPLE_WARNING =
  "SYNTHETIC EXAMPLE DATA. Added fields demonstrate the schema, not evidence or real outcomes. Dates and quantities on pending audits are illustrative only; lifecycle states are unchanged.";
export interface ExampleAddition {
  path: string;
  value: unknown;
  reason: string;
}
export interface ExampleData {
  classification: "synthetic";
  profile: string;
  warning: string;
  additions: ExampleAddition[];
}
export function completeExample(
  document: Record<string, unknown>,
  pod: PodName,
  agg: ProjectAggregate,
): { document: Record<string, unknown>; exampleData: ExampleData } {
  const additions: ExampleAddition[] = [];
  const anchor = (agg.start_on ?? agg.created_at).toISOString().slice(0, 10);
  const end = (agg.end_on ?? agg.start_on ?? agg.created_at).toISOString().slice(0, 10);
  const synthetic = (text: string) => `SYNTHETIC EXAMPLE — ${text}`;
  function valueFor(schema: JsonSchema, path: string): unknown {
    const key = path.split("/").at(-1);
    if (schema.type === "object") {
      const obj: Record<string, unknown> = {};
      for (const name of schema.required ?? [])
        obj[name] = valueFor(schema.properties?.[name] ?? {}, `${path}/${name}`);
      if (schema.properties?.project_id) obj.project_id = agg.project_identifier;
      if (path === "/agreement")
        obj.agreement_notes = synthetic(
          "Illustrative grant only; no agreement is held for this project.",
        );
      return obj;
    }
    const values: Record<string, unknown> = {
      general_additionality_approaches_used: "Financial additionality",
      general_additionality_approaches_used_explanation: synthetic(
        "Illustrative scenario: project costs exceed revenue without carbon finance; carbon revenue closes the funding gap. Figures and supporting evidence have not been assessed.",
      ),
      general_additionality_conclusion: synthetic(
        "Under the assumed funding-gap scenario the project would not proceed without carbon finance. This demonstrates an assessment conclusion; it is not a real additionality determination.",
      ),
      agreement_type: "grant",
      owner_account_id: agg.developer_account_id ?? `example-account:${agg.id}`,
      registry_project_id: agg.native_project_id,
      project_id: agg.project_identifier,
      vintage: anchor,
      vvb_id: `example-vvb:${agg.id}`,
      name: synthetic("Illustrative validation body"),
      vvb_type: ["Validation body"],
      verification_credential_issuer_id: `did:example:cdop:${agg.id}`,
      verified_quantity: 0,
      verification_report_url: [`https://example.invalid/synthetic/${agg.id}/verification-report`],
      unit_level_compliance_potential_eligibility: "CORSIA First Phase scope (2024-2026)",
      current_crediting_period_number: 1,
      carbon_credit_ownership_documentation: `https://example.invalid/synthetic/${agg.id}/ownership`,
      legal_compliance_documentation: `https://example.invalid/synthetic/${agg.id}/legal-compliance`,
      methods_used_to_assess_sdgs_and_other_cobenefits: [
        synthetic("Illustrative SDG screening; no measured co-benefit claim."),
      ],
      sdgs_the_project_plans_to_contribute_to: ["SDG 13: Climate Action"],
    };
    if (key && key in values) return values[key];
    if (
      key &&
      [
        "registration_date",
        "verification_date",
        "date_validation_planned",
        "date_validation_requested",
        "validation_date",
        "validation_period_start_date",
        "current_crediting_period_start_date",
      ].includes(key)
    )
      return anchor;
    if (
      key &&
      [
        "date_validation_expiration",
        "validation_period_end_date",
        "current_crediting_period_end_date",
        "unit_level_accreditation_expiry_date",
      ].includes(key)
    )
      return end;
    throw new Error(`No reviewed synthetic example rule for ${path}`);
  }
  function walk(value: unknown, schema: JsonSchema, path: string): void {
    if (Array.isArray(value)) {
      value.forEach((v, i) => walk(v, schema.items ?? {}, `${path}/${i}`));
      return;
    }
    if (!value || typeof value !== "object") return;
    const obj = value as Record<string, unknown>;
    for (const key of schema.required ?? [])
      if (obj[key] === undefined) {
        const pointer = `${path}/${key}`;
        obj[key] = valueFor(schema.properties?.[key] ?? {}, pointer);
        additions.push({
          path: pointer,
          value: structuredClone(obj[key]),
          reason:
            "Required by CDOP v3 but absent from the synthetic aggregate; illustrative schema-completion value, not source evidence.",
        });
      }
    for (const [key, v] of Object.entries(obj))
      if (schema.properties?.[key]) walk(v, schema.properties[key], `${path}/${key}`);
  }
  const copy = structuredClone(document);
  walk(copy, loadSchema(pod), "");
  return {
    document: copy,
    exampleData: {
      classification: "synthetic",
      profile: EXAMPLE_PROFILE,
      warning: EXAMPLE_WARNING,
      additions,
    },
  };
}
