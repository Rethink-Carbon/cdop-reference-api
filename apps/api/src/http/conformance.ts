/**
 * Ties a CDOP document's validation errors back to SCHEMA-FEEDBACK.md. A document this API
 * produces may only fail validation for a reason the register records; an error no entry
 * explains is a bug here, and the conformance tests fail on it.
 */
import type { ValidationError, ValidationResult } from "@cdop/schemas";

interface Rule {
  ref: string;
  explains: (e: ValidationError, missing: ReadonlySet<string>) => boolean;
}

/** Dotted path of the property a `required` error names, e.g. `project.compliance_market_id`. */
function missingPath(e: ValidationError): string | undefined {
  const property = e.params.missingProperty;
  if (e.keyword !== "required" || typeof property !== "string") return undefined;
  const parent = e.instancePath.replace(/^\//, "").replace(/\/\d+/g, "").replace(/\//g, ".");
  return parent ? `${parent}.${property}` : property;
}

/**
 * Metadata: a required value the projection reported as unpublished, by the entry that
 * records why. Paths are dotted with array indices removed, as `missingPath` returns them.
 */
const UNPUBLISHED_METADATA: Readonly<Record<string, string>> = {
  "project_registry_history.registrations.registration_date": "CDOP-FB-035",
  "project.verification.verification_date": "CDOP-FB-035",
  "project.verification.verified_quantity": "CDOP-FB-035",
  "project.verification.verification_report_url": "CDOP-FB-035",
  "project.verification.verification_credential_issuer_id": "CDOP-FB-039",

  "validation.date.date_validation_expiration": "CDOP-FB-035",
  "validation.date.date_validation_planned": "CDOP-FB-035",
  "validation.date.date_validation_requested": "CDOP-FB-035",
  "validation.validation_event.validation_date": "CDOP-FB-035",
  "validation.validation_event.validation_period_start_date": "CDOP-FB-035",
  "validation.validation_event.validation_period_end_date": "CDOP-FB-035",
  "validation_body.details.validator_name": "CDOP-FB-035",
  "validation_body.details.validation_body_selection": "CDOP-FB-035",
  "validation_body.details.validation_body_team_members_and_roles": "CDOP-FB-035",
  "verification.reporting.verification_date": "CDOP-FB-035",
  "verification.quantity.verified_quantity": "CDOP-FB-035",
  "validation_body.details.validation_body_sectoral_scopes": "CDOP-FB-038",
  "verification.verification_credential_issuer_id": "CDOP-FB-039",
};

const RULES: readonly Rule[] = [
  {
    ref: "CDOP-FB-042",
    explains: (e, missing) => {
      const path = missingPath(e);
      return path !== undefined && path.startsWith("additionality.") && missing.has(path);
    },
  },
  {
    ref: "CDOP-FB-035",
    explains: (e, missing) => {
      const path = missingPath(e);
      return path !== undefined && path.startsWith("project.validation.") && missing.has(path);
    },
  },
  // v3 separates labels, but still requires values the source aggregate does not hold.
  {
    ref: "CDOP-FB-029",
    explains: (e, missing) => {
      const path = missingPath(e);
      return (
        path !== undefined &&
        missing.has(path) &&
        [
          "unit.accreditation.unit_level_accreditation_expiry_date",
          "unit.compliance.unit_level_compliance_potential_eligibility",
        ].includes(path)
      );
    },
  },
  // The UK codes are missing from the crediting program and methodology enums.
  {
    ref: "CDOP-FB-028",
    explains: (e) =>
      e.keyword === "enum" &&
      (/^\/crediting_program\/crediting_program\/\d+\/crediting_program_name$/.test(
        e.instancePath,
      ) ||
        /^\/methodology\/details\/methodology_name$/.test(e.instancePath)),
  },
  // Published metadata requires values registries do not publish (one rule per register entry).
  ...["CDOP-FB-035", "CDOP-FB-038", "CDOP-FB-039"].map((ref): Rule => ({
    ref,
    explains: (e, missing) => {
      const path = missingPath(e);
      return path !== undefined && missing.has(path) && UNPUBLISHED_METADATA[path] === ref;
    },
  })),
  // Mechanically derived `required`: only for what the projection itself reported as unpublished.
  {
    ref: "CDOP-FB-005",
    explains: (e, missing) => {
      const path = missingPath(e);
      return path !== undefined && (missing.has(path) || missing.has(path.split(".")[0] as string));
    },
  },
];

export interface Conformance {
  valid: boolean;
  /** Register entries that explain the errors, in register order. */
  refs: string[];
  /** Errors no register entry explains. Always empty unless there is a bug in the projection. */
  unexplained: ValidationError[];
}

export function explainConformance(
  validation: ValidationResult,
  missing: readonly string[],
): Conformance {
  const refs = new Set<string>();
  const unexplained: ValidationError[] = [];
  const missingSet = new Set(missing);
  for (const e of validation.errors) {
    const rule = RULES.find((r) => r.explains(e, missingSet));
    if (rule) refs.add(rule.ref);
    else unexplained.push(e);
  }
  return { valid: validation.valid, refs: [...refs].sort(), unexplained };
}

/** `valid`, or `invalid; errors=3; missing=agreement; ref=CDOP-FB-005,CDOP-FB-020; placeholders=unit`. */
export function conformanceHeader(
  validation: ValidationResult,
  result: { missing: readonly string[]; placeholders: readonly string[] },
): string {
  const placeholders = result.placeholders.length
    ? `; placeholders=${result.placeholders.join(",")}`
    : "";
  if (validation.valid) return `valid${placeholders}`;
  const { refs, unexplained } = explainConformance(validation, result.missing);
  const missing = result.missing.length ? `; missing=${result.missing.join(",")}` : "";
  const ref = refs.length ? `; ref=${refs.join(",")}` : "";
  return `invalid; errors=${validation.errors.length}${missing}${ref}${unexplained.length ? `; unexplained=${unexplained.length}` : ""}${placeholders}`;
}
