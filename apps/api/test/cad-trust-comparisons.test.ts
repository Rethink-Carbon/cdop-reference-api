import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function report<T>(name: string): T {
  return JSON.parse(
    readFileSync(new URL(`../public/atlas/cad-trust/${name}.json`, import.meta.url), "utf8"),
  ) as T;
}
interface Fragment {
  project: {
    current_registry_project_link?: string;
    status?: { project_status: string; is_current: boolean }[];
    validation?: unknown[];
    verification?: unknown[];
  };
  registry?: { registry_website?: string };
  project_registry_history: { registrations: { registry_project_link?: string }[] };
  vvb?: { name: string; vvb_type: string[] };
  methodology_version?: { details: { version_label: string } };
}
interface Study {
  key: string;
  link: string;
  status: string;
  fields: { path?: string; value: unknown; decision: string }[];
  fragment: Fragment;
  counts: { verification: number | null };
}
const studies = report<{ projects: { primary: Study; other?: Study }[] }>(
  "projects",
).projects.flatMap((p) => (p.other ? [p.primary, p.other] : [p.primary]));
const byKey = Object.fromEntries(studies.map((s) => [s.key, s]));
const observer = report<{ results: { id: string; cdop?: { fragment: Fragment } }[] }>("v2").results;
const byId = Object.fromEntries(observer.map((s) => [s.id, s.cdop?.fragment]));

describe("CDOP v3 public comparisons", () => {
  it("keeps dashboard, report and v2 periods separate", () => {
    const hero = report<{ fragment: Fragment; supplementaryEvidence: unknown }>("verra-1582");
    expect(hero.fragment).toMatchObject({
      methodology: { details: { methodology_code: "ACM0002" } },
      vvb: { vvb_type: ["Validation body"] },
    });
    expect(hero.fragment.project.verification).toBeUndefined();
    expect(hero.fragment.methodology_version).toBeUndefined();
    expect(hero.supplementaryEvidence).toMatchObject({
      monitoring: { periodStart: "2021-04-01", methodologyVersion: "17.0" },
    });
    const co = report<{ fragment: Fragment }>("cercarbono-67");
    expect(co.fragment.project.validation).toBeUndefined();
    expect(co.fragment.vvb?.vvb_type).toEqual(["Validation body", "Verification body"]);
    expect(co.fragment.project.verification).toEqual([
      {
        verification_reporting_period_start: "2020-01-01",
        verification_reporting_period_end: "2020-12-31",
      },
    ]);
    expect(byId["cercarbono-67"]?.project.verification).toEqual([
      {
        verification_reporting_period_start: "2018-01-01",
        verification_reporting_period_end: "2018-12-31",
      },
    ]);
    expect(byId["cercarbono-67"]?.vvb?.name).toBe("Versa Expertos en Certificación");
  });
  it("keeps absent validators and unconfirmed timestamps out of the ACI registration", () => {
    const baseline = report<{ rows: unknown[] }>("mapping-report");
    expect(baseline.rows).toContainEqual(
      expect.objectContaining({
        sourceField: "validation.body",
        target: "vvb.name",
        fieldValid: null,
        emitted: false,
      }),
    );
    expect(baseline.rows).toContainEqual(
      expect.objectContaining({
        sourceField: "validation.date",
        target: "project.validation.0.validation_date",
        fieldValid: true,
        emitted: false,
      }),
    );
  });
  it.each(["pc", "wcc"])("retains only the supplied validator role in %s", (id) => {
    expect(byId[id]?.vvb).toEqual({
      name: "Soil Association Certification Ltd",
      vvb_type: ["Validation body"],
    });
    expect(byId[id]?.project.validation).toBeUndefined();
    expect(byId[id]?.project.verification).toBeUndefined();
  });
  it("distinguishes websites, document shares and registry project links across the studies", () => {
    expect(studies).toHaveLength(13);
    for (const { key, link, fragment, status } of studies) {
      const home = ["colorados-cdm", "sihwa", "kima", "cooking", "icraft"].includes(key);
      const page = home || ["bangkok", "rice"].includes(key) ? undefined : link;
      expect(fragment.registry?.registry_website, key).toBe(home ? link : undefined);
      expect(fragment.project_registry_history.registrations[0]?.registry_project_link, key).toBe(
        page,
      );
      expect(fragment.project.current_registry_project_link, key).toBe(page);
      if (["Certified", "Verified"].includes(status))
        expect(fragment.project.status).toBeUndefined();
      else expect(fragment.project.status).toEqual([{ project_status: status, is_current: true }]);
    }
  });
  it("preserves exact version labels without collapsing multiple methods", () => {
    const expected: Record<string, string> = { rice: "04.0", kima: "5.1.0", sihwa: "4.0" };
    for (const { key, fragment } of studies)
      expect(fragment.methodology_version?.details.version_label, key).toBe(expected[key]);
    for (const key of ["bangkok", "colorados-cdm"]) {
      const versions = byKey[key]?.fields.filter(
        (f) => f.path === "methodology_version.details.version_label",
      );
      expect(versions).toHaveLength(2);
      expect(versions?.every((f) => f.decision === "Review")).toBe(true);
    }
  });
  it("keeps different bodies and duplicate validation references separate", () => {
    expect(byKey.bangkok?.fragment.vvb).toBeUndefined();
    expect(
      byKey.bangkok?.fields.filter((f) => f.path === "vvb.vvb_type").map((f) => f.value),
    ).toEqual([["Validation body"], ["Verification body"]]);
    expect(byKey.sihwa?.fragment.vvb?.vvb_type).toEqual(["Validation body", "Verification body"]);
    expect(byKey.sahbio?.fragment.project.validation).toEqual([
      expect.objectContaining({ validation_date: "2026-11-07" }),
      expect.objectContaining({ validation_date: "2026-11-11" }),
    ]);
    for (const event of byKey.sahbio?.fragment.project.validation ?? [])
      expect(event).not.toHaveProperty("validation_id");
  });
  it("separates unknown global IDs and missing audited quantities from reporting dates", () => {
    for (const { fields, counts, fragment } of studies) {
      expect(fragment.project.verification?.length ?? 0).toBe(counts.verification ?? 0);
      for (const [i, event] of (fragment.project.verification ?? []).entries()) {
        expect(Object.keys(event as object).sort()).toEqual([
          "verification_reporting_period_end",
          "verification_reporting_period_start",
        ]);
        const prefix = `project.verification.${i}.`;
        expect(
          fields.filter((f) => f.path === prefix + "verification_id" && f.decision === "Review"),
        ).toHaveLength(2);
        for (const key of ["verified_quantity", "verification_report_url"])
          expect(fields).toContainEqual(
            expect.objectContaining({ path: prefix + key, decision: "Not supplied", value: null }),
          );
      }
    }
  });
});

describe("CAD Trust v2 demo export", () => {
  const { demo, results } = report<{
    results: { id: string; records?: unknown }[];
    demo: {
      exportedOn: string;
      results: {
        id: string;
        slug: string;
        counts: Record<string, number>;
        records: { issuance: unknown[]; verification: unknown[] };
        cdop: { fragment: Fragment; valid: boolean };
        sample?: {
          units: { fragment: { unit: { retirement?: unknown[]; status?: unknown[] } } }[];
        };
      }[];
    };
  }>("v2");
  const projects = Object.fromEntries(demo.results.map((r) => [r.id, r]));

  it("keeps the public search and the four demo records separate", () => {
    expect(results.filter((r) => r.records)).toHaveLength(2);
    expect(demo.exportedOn).toBe("2026-12-21");
    expect(Object.keys(projects)).toEqual(["ACI-00001", "VCS1582", "CDC-67", "P160339"]);
    const page = readFileSync(
      new URL("../public/atlas/cad-trust/v2.html", import.meta.url),
      "utf8",
    );
    for (const { id, slug, cdop } of demo.results) {
      expect(page).toContain('id="demo-' + slug + '"');
      expect(cdop.valid).toBe(false);
      expect(cdop.fragment.project).not.toHaveProperty("project_id");
      expect(cdop.fragment.project_registry_history.registrations[0]).toMatchObject({
        registry_project_id: id,
      });
    }
    expect(JSON.stringify(demo)).not.toMatch(
      /testnet|orgUid|cadTrust\w+Id|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-/i,
    );
  });

  it("keeps ACI listed without inventing an issuance or validation", () => {
    const aci = projects["ACI-00001"];
    expect(aci?.records.issuance).toEqual([]);
    expect(aci?.cdop.fragment).toMatchObject({
      project: {
        status: [{ project_status: "Listed", is_current: true }],
        location: [{ country_code: "IND" }],
        mitigation: ["Energy distribution", "Solar", "Wind"].map((project_type) => ({
          project_type,
        })),
      },
      methodology_version: { details: { version_label: "1.1" } },
    });
    expect(aci?.cdop.fragment.project.validation).toBeUndefined();
    expect(aci?.cdop.fragment.project.verification).toBeUndefined();
    expect(aci?.cdop.fragment).not.toHaveProperty("unit");
  });

  it("links ten separate Verra blocks to one issuance within the longer verification", () => {
    const v = projects.VCS1582;
    expect(v?.counts).toMatchObject({ rows: 166, total: 1394168 });
    expect(v?.records.issuance).toHaveLength(22);
    expect(v?.cdop.fragment.project.verification).toHaveLength(6);
    expect(v?.cdop.fragment.project.verification).toContainEqual({
      verification_reporting_period_start: "2021-04-01",
      verification_reporting_period_end: "2022-06-30",
    });
    expect(v?.sample).toMatchObject({
      issuanceId: "VCS1582-15411",
      linkedIssuances: ["VCS1582-15410", "VCS1582-15411"],
      linkedQuantity: 271146,
    });
    const units = v?.sample?.units.map((u) => u.fragment.unit) ?? [];
    expect(units).toHaveLength(10);
    expect(units.filter((u) => u.retirement)).toHaveLength(6);
    expect(units.filter((u) => !u.status && !u.retirement)).toHaveLength(4);
    expect(units).toContainEqual(
      expect.objectContaining({
        credit_block: [expect.objectContaining({ quantity: 1629 })],
        retirement: [expect.objectContaining({ retirement_beneficiary: "Sunshine Coast Airport" })],
      }),
    );
  });

  it("retains the new Colombian periods and excludes Ghana’s placeholder serials", () => {
    const co = projects["CDC-67"];
    expect(co?.counts).toMatchObject({ rows: 249, total: 1563342 });
    expect(co?.records.issuance).toHaveLength(7);
    expect(co?.cdop.fragment.project.verification).toHaveLength(3);
    expect(co?.cdop.fragment.vvb).toBeUndefined();
    const gh = projects.P160339;
    expect(gh?.counts).toEqual({
      rows: 28,
      total: 5702785,
      Held: 4326735,
      Retired: 24882,
      Buffer: 1351168,
    });
    expect(JSON.stringify(gh)).not.toMatch(/unitSerialId|serial_number|P160339-20/);
  });
});
