// Shared decisions for the dated dashboard, observer and registry comparisons.
// A field callback checks the pinned schema even when the last argument withholds a value.
export const catsName = "Carbon Assets Tracking System (CATS)";
export const catsNote =
  "“Tracking” is correct. CDOP v3.0.0 lists “Trading” in error. We kept the source spelling and left the name out pending correction.";
export const statusNote =
  "We preserve matching labels as proposals. The meaning of each lifecycle stage still needs confirmation.";
const projectLinkPath = "project_registry_history.registrations.0.registry_project_link";
export function registryLink(link) {
  const url = new URL(link);
  if (url.pathname === "/" && !url.search && !url.hash)
    return {
      target: "registry.registry_website",
      note: "This is the registry homepage. The registry_project_link field needs a page for this specific project.",
      use: true,
    };
  if (url.hostname === "share.dma.swiss")
    return {
      target: projectLinkPath,
      note: "This points to shared documents. We could not confirm a public registry project page.",
      use: false,
    };
  return { target: projectLinkPath, note: "Project-specific registry link.", use: true };
}

export function mapRegistry(field, registry, link, status) {
  field(
    "Registry name",
    "project_registry_history.registrations.0.registry_name",
    registry,
    registry === catsName ? catsNote : "",
  );
  const { target, note, use } = registryLink(link);
  field("Registry link", target, link, note, use);
  if (use && target === projectLinkPath)
    field(
      "Current project link",
      "project.current_registry_project_link",
      link,
      "Current registry page at capture.",
    );
  if (field("Status", "project.status.0.project_status", status, statusNote))
    field(
      "Status at capture",
      "project.status.0.is_current",
      true,
      "Current when the source was captured.",
    );
}

// The Full List contains a single VVB. Keep distinct bodies paired with their own roles.
export function bodyRoles(validators, verifiers) {
  const roles = new Map();
  for (const [names, role] of [
    [validators, "Validation body"],
    [verifiers, "Verification body"],
  ]) {
    for (const name of new Set(names)) {
      if (!name || name === "NULL") continue;
      if (!roles.has(name)) roles.set(name, []);
      roles.get(name).push(role);
    }
  }
  return roles;
}
export function mapBodies(field, validators, verifiers) {
  const bodies = bodyRoles(validators, verifiers);
  for (const [name, roles] of bodies) {
    const single = bodies.size === 1;
    const note = single
      ? "The name and role fit. Linking the body to an event still needs its vvb_id."
      : "The source names different organisations. Each needs a separate VVB record and ID.";
    field(roles.join(" and "), "vvb.name", name, note, single);
    field("Role of " + name, "vvb.vvb_type", roles, note, single);
  }
}

export const versionPath = "methodology_version.details.version_label";
const methodLabels = {
  ACM0002: "CDM - ACM0002",
  "CDM - ACM0001: Flaring or use of landfill gas": "CDM - ACM0001",
  ACM0001: "CDM - ACM0001",
  AM0028: "CDM - AM0028",
  "AMS-III.AU": "CDM - AMS-III.AU.",
  "CDM - AMS-I.F.": "CDM - AMS-I.F.",
};
export function mapMethods(field, methods) {
  const single = methods.length === 1;
  for (const {
    methodologyCode: code,
    methodologyName: name,
    methodologyVersion: version,
  } of methods) {
    const note = single
      ? ""
      : "Keep each method with its own version. The extract holds one method.";
    const combined = code === name && code?.includes(" ");
    field(
      "Methodology code",
      "methodology.details.methodology_code",
      code,
      combined ? "The source repeats the full label as a code. Confirm the published code." : note,
      single && !combined,
    );
    const target = "methodology.details.methodology_name";
    field(
      "Methodology name",
      target,
      name,
      note ||
        "The methodology list checks the name independently of registry spelling and version.",
      single,
    );
    const candidate =
      methodLabels[code] ?? (["BCR0002", "BCR0005"].includes(code) ? code + "_" + name : null);
    if (candidate && candidate !== name)
      field(
        "Possible name for " + code,
        target,
        candidate,
        "Candidate based on the code. Confirm the programme and method before substitution.",
        false,
      );
    field(
      "Version of " + code,
      versionPath,
      version,
      version
        ? note || "Published label only. The source supplies no confirmed CDOP version ID."
        : "The observer supplies no version for this method.",
      single,
    );
  }
}

export function mapVerification(field, v, index) {
  const prefix = "project.verification." + index + ".";
  // The captured observer rows only contain identifiers, dates, a body and relationship metadata.
  // Revisit these gaps if a later snapshot adds report or quantity evidence.
  if (Object.keys(v).some((key) => /report|quantity|volume/i.test(key)))
    throw new Error("Review additional verification evidence for " + v.verificationId);
  field(
    "Verification reference",
    prefix + "verification_id",
    v.verificationId,
    "Registry reference. Global uniqueness is unconfirmed.",
    false,
  );
  if (v.cadTrustVerificationId)
    field(
      "cadTrustVerificationId",
      prefix + "verification_id",
      v.cadTrustVerificationId,
      "Confirm the scope of the CAD Trust UUID before using it as a global CDOP ID.",
      false,
    );
  field(
    "Verification start",
    prefix + "verification_reporting_period_start",
    v.verificationStartDate,
  );
  field("Verification end", prefix + "verification_reporting_period_end", v.verificationEndDate);
  field(
    "Verification report",
    prefix + "verification_report_url",
    null,
    "The captured verification has no report URL.",
  );
  field(
    "Verified quantity",
    prefix + "verified_quantity",
    null,
    "The captured verification gives no audited volume. Issuances and unit balances cannot supply it.",
  );
}
