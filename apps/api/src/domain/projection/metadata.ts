/** Published v3 metadata over the same aggregate used by HAL and the ledger. */
import type { ProjectAggregate, VerificationEvent } from "../../seed/aggregate.js";
import { documentUrl, type ProjectionContext } from "./context.js";
import type { ProjectionOptions } from "./cdop.js";

const iso = (d: Date | undefined) => d?.toISOString().slice(0, 10);
const clean = (value: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined));

export function selectVerification(
  agg: ProjectAggregate,
  id?: string,
): VerificationEvent | undefined {
  if (id) return agg.verifications.find((v) => v.id === id);
  const rows = [...agg.verifications].sort((a, b) => a.sequence - b.sequence);
  return [...rows].reverse().find((v) => v.status === "completed") ?? rows.at(-1);
}

const CLAIM: Record<string, string> = {
  CARBON_REMOVAL: "Carbon removal",
  EMISSION_REDUCTION: "Emission reduction",
  EMISSION_AVOIDANCE: "Emission avoidance",
};
const UOM: Record<string, string> = {
  tCO2e: "tCO2e (Metric tonnes of CO2 equivalent)",
  kgCO2e: "kgCO2e (Kilograms of CO2 equivalent)",
};
function auditStatus(v: VerificationEvent): string | undefined {
  if (v.status === "completed")
    return v.opinion === "negative"
      ? "Fail (Non-compliant / verification rejected)"
      : v.opinion === "qualified"
        ? "Pass with reservations (Approved, but with Forward Action Requests / FARs)"
        : "Pass (Fully compliant with zero reserves)";
  if (v.status === "rejected") return "Fail (Non-compliant / verification rejected)";
  if (v.status === "changes_requested")
    return "Requires corrective action (On hold pending CAR resolution)";
  if (["planned", "submitted", "in_review"].includes(v.status))
    return "Pending review (Audit currently in progress)";
  return undefined;
}

export function buildMetadata(
  agg: ProjectAggregate,
  ctx: ProjectionContext,
  opts: ProjectionOptions,
) {
  const missing: string[] = [],
    placeholders: string[] = [];
  const absent = <T>(path: string, value: T | undefined): T | undefined => {
    if (value === undefined && !missing.includes(path)) missing.push(path);
    return value;
  };
  const text = (path: string, value: string | undefined) => {
    if (value !== undefined) return value;
    if (opts.strict) {
      placeholders.push(path);
      return "Not published";
    }
    return absent(path, value);
  };
  const registry = ctx.registry(agg.registry_id),
    program = ctx.program(agg.crediting_program_id);
  const standard = ctx.standard(agg.standard_id),
    mv = ctx.methodologyVersion(agg.methodology_version_id);
  const globalId = agg.project_identifier;
  const registryUrl =
    agg.native_project_url ??
    registry?.project_url_template
      ?.replace("{native_project_id}", agg.native_project_id)
      .replace("{standard}", agg.standard_id);
  // The aggregate stores only the current registry association, not historical transfers.
  const project_registry_history = clean({
    project_id: globalId,
    // modified_at is a local API timestamp, not the source-registry update watermark.
    registrations: [
      clean({
        registry_id: registry?.id,
        registry_name: registry?.cdop_name,
        registry_project_id: agg.native_project_id,
        registry_project_link: registryUrl,
        registration_date: absent(
          "project_registry_history.registrations.registration_date",
          iso(agg.registered_on),
        ),
        is_current: true,
        crediting_program_id: program?.id,
        registry_account_id: agg.developer_account_id,
        registry_account_name: ctx.account(agg.developer_account_id)?.name,
      }),
    ],
  });
  const validation = [...agg.validations]
    .sort((a, b) => a.sequence - b.sequence)
    .map((v) => {
      const cp = agg.creditingPeriods.find((c) => c.id === v.crediting_period_id);
      const stages =
        v.status === "planned"
          ? []
          : [
              "Desk review",
              ...(v.site_visit_start_on ? ["On-site audits and interviews"] : []),
              ...(v.status === "changes_requested" ? ["Resolution of findings"] : []),
              ...(v.status === "completed" && (v.report_document_id || v.report_url)
                ? ["Final validation report issued"]
                : []),
            ];
      const gap = <T>(key: string, value: T | undefined) =>
        absent(`project.validation.${key}`, value);
      return clean({
        validation_id: v.id,
        validation_type: "Project validation",
        validation_vvb_id: v.vvb_organisation_id ? [v.vvb_organisation_id] : undefined,
        current_crediting_period_start_date: gap(
          "current_crediting_period_start_date",
          iso(cp?.start_on),
        ),
        current_crediting_period_end_date: gap(
          "current_crediting_period_end_date",
          iso(cp?.end_on),
        ),
        current_crediting_period_number: gap("current_crediting_period_number", cp?.number),
        date_validation_expiration: gap(
          "date_validation_expiration",
          iso(v.expires_on ?? agg.validation_deadline_on),
        ),
        date_validation_planned: gap("date_validation_planned", iso(v.site_visit_start_on)),
        date_validation_requested: gap("date_validation_requested", iso(v.submitted_on)),
        validation_date: gap(
          "validation_date",
          v.status === "completed" ? iso(v.decided_on) : undefined,
        ),
        validation_is_planned: v.status === "planned",
        validation_period_start_date: gap("validation_period_start_date", iso(v.submitted_on)),
        validation_period_end_date: gap("validation_period_end_date", iso(v.decided_on)),
        validation_report_link: v.report_document_id
          ? documentUrl(ctx, agg.id, v.report_document_id)
          : v.report_url,
        validation_report_summary: v.notes,
        validation_stages: stages,
        // Rejected/withdrawn are not v3 enum members: keep the reason and omit a false success.
        status: [
          {
            ...(v.status === "completed"
              ? { validation_status: "Completed" }
              : v.status === "planned"
                ? { validation_status: "Not started" }
                : stages.length
                  ? { validation_status: stages.at(-1) }
                  : {}),
            validation_status_reason: v.status,
            is_current: true,
          },
        ],
      });
    });
  const verification = [...agg.verifications]
    .sort((a, b) => a.sequence - b.sequence)
    .map((v) => {
      const completed = v.status === "completed";
      const verified =
        !completed || v.gross_verified_quantity === undefined
          ? undefined
          : v.gross_verified_quantity -
            v.leakage_deduction -
            v.buffer_deduction -
            v.uncertainty_deduction;
      const uncertaintyPercent =
        v.uncertainty_basis === "percentage"
          ? v.uncertainty_margin
          : v.gross_verified_quantity
            ? Math.round((v.uncertainty_deduction / v.gross_verified_quantity) * 10000) / 100
            : undefined;
      const report = v.report_document_id
        ? documentUrl(ctx, agg.id, v.report_document_id)
        : v.report_url;
      return clean({
        verification_id: v.id,
        verification_vvb_id: v.vvb_organisation_id ? [v.vvb_organisation_id] : undefined,
        verification_claim_type: CLAIM[v.claim_type],
        verification_description: `Verification ${v.sequence} of ${agg.name}, covering ${iso(v.monitoring_period_start_on)} to ${iso(v.monitoring_period_end_on)}.`,
        verification_reporting_period_start: iso(v.monitoring_period_start_on),
        verification_reporting_period_end: iso(v.monitoring_period_end_on),
        verification_date: absent(
          "project.verification.verification_date",
          completed ? iso(v.verified_on) : undefined,
        ),
        verified_quantity: absent("project.verification.verified_quantity", verified),
        verification_quantity_uom: UOM[v.uom],
        verification_applied_standard: standard
          ? `${standard.cdop_name}${ctx.standardVersion(agg.standard_version_id) ? ` v${ctx.standardVersion(agg.standard_version_id)}` : ""}`
          : undefined,
        verification_applied_methodology_protocol: mv
          ? `${mv.cdop_name} v${mv.version}`
          : undefined,
        verification_report_url: absent(
          "project.verification.verification_report_url",
          report ? [report] : undefined,
        ),
        verification_credential_issuer_id: text(
          "project.verification.verification_credential_issuer_id",
          undefined,
        ),
        ...(verified === undefined
          ? {}
          : {
              verification_leakage_deduction_quantity: v.leakage_deduction,
              verification_uncertainty_deduction_margin: uncertaintyPercent,
              verification_buffer_pool_deduction_quantity: v.buffer_deduction,
            }),
        ...(auditStatus(v)
          ? { status: [{ verification_audit_checkpoint_status: auditStatus(v), is_current: true }] }
          : {}),
      });
    });
  const org = ctx.org(agg.vvb_organisation_id);
  const roles = [
    ...(agg.validations.some((v) => v.vvb_organisation_id === org?.id) ? ["Validation body"] : []),
    ...(agg.verifications.some((v) => v.vvb_organisation_id === org?.id)
      ? ["Verification body"]
      : []),
  ];
  // v3 has a singular VVB entity. Do not attribute other organisations' roles to this one.
  const vvb =
    org && roles.length ? { vvb_id: org.id, name: org.legal_name, vvb_type: roles } : undefined;
  if (!vvb) missing.push("vvb");
  const methodology = mv
    ? {
        project_id: globalId,
        methodology_id: mv.methodology_id,
        details: clean({
          methodology_name: mv.cdop_name,
          crediting_program: program?.cdop_name,
          methodology_code: mv.methodology_id,
        }),
      }
    : undefined;
  const methodology_version = mv
    ? {
        project_id: globalId,
        methodology_id: mv.methodology_id,
        methodology_version_id: mv.id,
        details: clean({ version_label: mv.version, version_document_url: mv.document_url }),
      }
    : undefined;
  const project_methodology_history = mv
    ? {
        project_id: globalId,
        project_methodology_history_id: `${globalId}:methodology:${mv.id}`,
        methodology_id: mv.methodology_id,
        methodology_version_id: mv.id,
      }
    : undefined;
  for (const [key, value] of Object.entries({
    methodology,
    methodology_version,
    project_methodology_history,
  }))
    if (!value) missing.push(key);
  return {
    validation,
    verification,
    missing,
    placeholders,
    sections: clean({
      registry: clean({
        project_id: globalId,
        registry_id: registry?.id,
        registry_name: registry?.cdop_name,
        registry_website: registry?.url,
      }),
      project_registry_history,
      methodology,
      methodology_version,
      project_methodology_history,
      vvb,
    }),
  };
}
