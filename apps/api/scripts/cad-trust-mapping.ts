/** Proposed, one-way field mapping. Not a registry adapter or a complete CDOP document. */
export const STATUS_RULES = [
  {
    source: "Listed",
    target: "Listed",
    reason: "Registry listing is preserved; no validation or registration is inferred.",
  },
  {
    source: "Registered",
    target: "Registered",
    reason: "Preserves the source assertion of registration; does not infer issuance.",
  },
  {
    source: "Validated",
    target: "Validated",
    reason: "Validation is preserved; registration is not inferred.",
  },
  {
    source: "Verified",
    target: null,
    reason:
      "CDOP has Verified and issuing; verification alone does not establish issuance. CAD Trust's definitions sheet omits Verified.",
  },
  {
    source: "Certified",
    target: null,
    reason:
      "No same-named CDOP value; CAD Trust's definitions sheet omits Certified. Clarification required.",
  },
  {
    source: "Completed",
    target: "Completed",
    reason: "Preserves end of project lifetime; does not infer unit retirement.",
  },
  {
    source: "Withdrawn",
    target: "Withdrawn",
    reason: "Preserves withdrawal; does not substitute De-registered.",
  },
  {
    source: "Inactive",
    target: "Inactive",
    reason: "Preserves inactivity; does not infer withdrawal.",
  },
  { source: "Rejected", target: "Rejected", reason: "Preserves rejection of registration." },
] as const;

export function mapDashboardProject(source: Record<string, unknown>) {
  const nonempty = (value: unknown): value is string =>
    typeof value === "string" && value.trim().length > 0;
  const project: {
    project_id?: string;
    project_id_type?: string;
    status?: { project_status: string; is_current: boolean }[];
  } = {};
  const issues: string[] = [];
  // Never coerce IDs to numbers or use the warehouse ID as a registry ID.
  if (nonempty(source.id) && nonempty(source.standard)) {
    project.project_id = source.id;
    project.project_id_type = "current registry project id";
  } else issues.push("Registry ID and registry context must both be non-empty strings.");
  const rule = STATUS_RULES.find((entry) => entry.source === source.status);
  if (rule?.target) {
    project.status = [{ project_status: rule.target, is_current: true }];
  } else {
    issues.push(rule?.reason ?? "Missing or unrecognised status; no mapping applied.");
  }
  return {
    mappingVersion: "0.1.0",
    reviewStatus: "proposed for review",
    direction: "CAD Trust dashboard snapshot to CDOP 2.1.0 fragment",
    fragment: { project },
    // Kept outside the CDOP payload; this envelope is a local example format.
    source: structuredClone(source),
    issues,
    statusDecision: rule?.target ? "proposed equivalent" : "unmapped",
    rationale: rule?.reason ?? "No approved rule for this value.",
    retainedOutsideCdop: ["warehouseProjectId", "standard", "statusDate"],
  };
}
