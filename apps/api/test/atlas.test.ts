/**
 * /atlas, the visual explorer. Its routes never touch the database, so these tests run everywhere:
 * the pool below is created but never connected.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pino from "pino";
import { afterAll, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { createDb, createPool } from "../src/db/kysely.js";
import { loadEnv } from "../src/env.js";
import { createLinker } from "../src/http/context.js";
import { MAPBOX_GL, atlasCsp, publicMapboxToken } from "../src/routes/atlas.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const atlasDir = path.resolve(here, "../public/atlas");
const pools: Array<ReturnType<typeof createPool>> = [];

function appWith(MAPBOX_API_KEY?: string, analytics: Record<string, string> = {}) {
  const env = loadEnv({
    DATABASE_URL: "postgres://unused@127.0.0.1:1/unused",
    PUBLIC_BASE_URL: "http://localhost:3000",
    LOG_LEVEL: "silent",
    ...(MAPBOX_API_KEY ? { MAPBOX_API_KEY } : {}),
    ...analytics,
  });
  const pool = createPool(env.DATABASE_URL, 1);
  pools.push(pool);
  return createApp({
    env,
    db: createDb(pool),
    log: pino({ level: "silent" }),
    linker: createLinker(env),
    schemaVersion: "test",
    apiVersion: "0.0.0-test",
    startedAt: new Date(),
  });
}

afterAll(async () => {
  await Promise.all(pools.map((p) => p.end()));
});

const directive = (csp: string, name: string) =>
  csp
    .split(";")
    .map((d) => d.trim())
    .find((d) => d.startsWith(`${name} `)) ?? "";

describe("atlas", () => {
  it("links the visible CDOP address back to the root beside each Rethink logo", async () => {
    const app = appWith();
    for (const path of [
      "/",
      "/atlas/",
      "/atlas/review.html",
      "/atlas/examples.html",
      "/atlas/feedback.html",
    ]) {
      const html = await (await app.request(path)).text();
      const brand = html.match(/<a [^>]*href="\/"[^>]*>[\s\S]*?<\/a\s*>/)?.[0];
      expect(brand, path).toContain("rethink-logo-black.svg");
      expect(brand, path).toContain("cdop.rethinkcarbon.co.uk</span>");
    }
  });

  it("opens the review homepage without a redirect, map token or database", async () => {
    const app = appWith("pk.preview");
    const response = await app.request("/");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-security-policy")).toBe(atlasCsp(false));
    const html = await response.text();
    expect(html).not.toContain("pk.preview");
    const review = await (await app.request("/atlas/feedback.html")).text();
    for (const id of ["Bugs", "Decisions", "Resolved", "Outstanding"]) {
      expect(html).toContain('href="/atlas/feedback.html#' + id.toLowerCase() + '"');
      expect(review).toContain('name="status" id="' + id + '"');
    }
    for (const file of ["home.css", "review.html", "cad-trust/comparison.html", "feedback.html"]) {
      expect(html).toContain('href="/atlas/' + file + '"');
      expect((await app.request("/atlas/" + file)).status).toBe(200);
    }
    expect(html).toContain('href="/docs/"');
  });

  it("connects Atlas to each review step and serves the offline resources without a database", async () => {
    const app = appWith();
    const atlas = await app.request("/atlas/");
    expect(await atlas.text()).toContain('href="/atlas/review.html"');
    const response = await app.request("/atlas/review.html");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-security-policy")).toBe(atlasCsp(false));
    const review = await response.text();
    for (const id of ["overview", "mapping", "transfer", "feedback", "next"]) {
      expect(review).toContain(`href="#${id}"`);
      expect(review).toContain(`<section id="${id}">`);
    }
    const files = [...review.matchAll(/(?:href|src)="(?!https?:|data:|[/#])([^"#]+)/g)].map(
      (match) => match[1],
    );
    expect(files).toEqual(
      expect.arrayContaining(["review.js", "review.css", "cad-trust/comparison.html"]),
    );
    for (const file of files) expect((await app.request(`/atlas/${file}`)).status, file).toBe(200);
  });

  it("serves the evidence and next steps for every v3 feedback item", async () => {
    const app = appWith();
    const page = await (await app.request("/atlas/feedback.html")).text();
    expect(page).toContain("25 items still need work");
    expect((await app.request("/atlas/feedback.js")).status).toBe(200);
    const report = (await (await app.request("/atlas/feedback.json")).json()) as {
      counts: Record<string, number>;
      findings: {
        id: string;
        status: string;
        review?: string;
        action?: string;
        tests: { accepted: boolean }[];
      }[];
    };
    expect(report.counts).toEqual({ Resolved: 17, Partial: 15, Open: 10 });
    expect(report.findings).toHaveLength(42);
    const issues = report.findings.filter((f) => f.review === "Bugs");
    const decisions = report.findings.filter((f) => f.review === "Decisions");
    expect(issues.map((f) => f.id.slice(-3))).toEqual([
      "018",
      "033",
      "035",
      "036",
      "039",
      "040",
      "041",
    ]);
    expect(decisions).toHaveLength(18);
    const home = await (await app.request("/")).text();
    expect(home).toContain(
      `--issues: ${issues.length}; --outstanding: ${issues.length + decisions.length}; --total: ${report.findings.length}`,
    );
    expect(home).toContain(`<b>${issues.length}</b> Validation issues`);
    expect(home).toContain(`<b>${decisions.length}</b> For discussion`);
    expect(home).toContain(`<b>${report.counts.Resolved}</b> Resolved`);
    for (const [i, f] of report.findings.entries()) {
      expect(Boolean(f.review)).toBe(f.status !== "Resolved");
      expect(page).toContain(`id="${f.id}" data-review="${f.review ?? ""}"`);
      expect(f.id).toBe("CDOP-FB-" + String(i + 1).padStart(3, "0"));
      expect(page).toContain(`class="${f.status}" id="${f.id}"`);
      expect(Boolean(f.action)).toBe(f.status !== "Resolved");
    }
    expect(report.findings[34]?.tests.map((t) => t.accepted)).toEqual([false, false]);
    expect(report.findings[39]?.tests.map((t) => t.accepted)).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
  });

  it("explains each finding before revealing the technical evidence", async () => {
    const page = await (await appWith().request("/atlas/feedback.html")).text();
    const cards = [
      ...page.matchAll(/<article [^>]*id="(CDOP-FB-\d+)"[^>]*>([\s\S]*?)<\/article>/g),
    ];
    expect(cards).toHaveLength(42);
    for (const [, id, content = ""] of cards) {
      const [intro = "", detail] = content.split('<details class="technical">');
      expect(intro, id).not.toContain("<pre>");
      expect(
        [...intro.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map((m) => m[1]),
        id,
      ).toEqual([
        "What’s the problem?",
        "A real-world example",
        "Why does it matter?",
        "What’s already been fixed?",
        "What remains outstanding?",
      ]);
      expect(intro.match(/scope="col"/g), id).toHaveLength(3);
      const rows = [...intro.matchAll(/<tr><th scope="row">([\s\S]*?)<\/tr>/g)];
      expect(rows, id).toHaveLength(3);
      for (const row of rows) expect(row[0].match(/<td[ >]/g), id).toHaveLength(2);
      expect(detail, id).toContain("Original feedback and earlier checks");
      expect(detail, id).toContain("<details><summary>Schema details (JSON)</summary>");
      expect(page, id).toContain(`href="#${id}" data-review=`);
    }
    const linkCheck = cards.find(([, id]) => id === "CDOP-FB-018")?.[2] ?? "";
    expect(linkCheck).toContain("https://example.com/report.pdf");
    expect(linkCheck).toContain("“not a URL”");
    expect(linkCheck).toContain("“yesterday”");
    expect([...linkCheck.matchAll(/<td class="(match|gap)">/g)].map((m) => m[1])).toEqual([
      "match",
      "gap",
      "match",
    ]);
  });

  it("keeps project findings separate and links both reviews to their evidence", async () => {
    const app = appWith();
    const page = await (await app.request("/atlas/feedback.html")).text();
    const projects = await (await app.request("/atlas/cad-trust/projects.html")).text();
    const home = await (await app.request("/")).text();
    expect(home).toContain('href="/atlas/feedback.html#projects"');
    expect(page).toContain('href="#projects">Project findings · 4');
    const report = (await (await app.request("/atlas/feedback.json")).json()) as {
      variations: number;
      projectReview: {
        findings: {
          id: string;
          related: string[];
          cases: string[];
          tests: { accepted: boolean }[];
        }[];
        examplesByFinding: Record<string, { key: string; note: string }[]>;
      };
    };
    expect(report.variations).toBe(65);
    const { findings, examplesByFinding } = report.projectReview;
    expect(findings.map((f) => f.id)).toEqual([
      "CDOP-PF-001",
      "CDOP-PF-002",
      "CDOP-PF-003",
      "CDOP-PF-004",
    ]);
    expect(findings.map((f) => f.tests.map((t) => t.accepted))).toEqual([
      [true, true, true, true],
      [true, true, true],
      [false, true, true],
      [true, true, false],
    ]);
    const getCard = (html: string, id: string) =>
      html.split('id="' + id + '"')[1]?.split("</article>")[0] ?? "";
    function checkLink(id: string, key: string) {
      expect(getCard(page, id)).toContain('href="cad-trust/projects.html#' + key + '"');
      expect(getCard(projects, key)).toContain('href="../feedback.html#' + id + '"');
    }
    for (const f of findings) {
      const card = getCard(page, f.id);
      expect(card.match(/scope="row"/g)).toHaveLength(3);
      expect(card).toContain('<details class="technical">');
      for (const id of f.related) {
        expect(getCard(page, id)).toContain('href="#' + f.id + '"');
        expect(card).toContain('href="#' + id + '"');
      }
      for (const key of f.cases) checkLink(f.id, key);
    }
    const used = new Set<string>();
    for (const [id, entries] of Object.entries(examplesByFinding)) {
      for (const { key, note } of entries) {
        checkLink(id, key);
        used.add(key);
        expect(note.length).toBeGreaterThan(0);
      }
    }
    expect(used.size).toBe(12);
  });

  it("keeps the public project studies separate from the synthetic API", async () => {
    const app = appWith();
    const base = "/atlas/cad-trust/projects";
    for (const page of [
      "/",
      "/atlas/",
      "/atlas/cad-trust/comparison.html",
      "/atlas/cad-trust/v2.html",
    ]) {
      expect(await (await app.request(page)).text()).toContain("projects.html");
    }
    const html = await (await app.request(base + ".html")).text();
    expect(html.match(/<article id=/g)).toHaveLength(12);
    expect(html).toContain('id="compare"');
    for (const asset of [".css", ".js", ".json"]) {
      expect((await app.request(base + asset)).status).toBe(200);
    }
    const report = (await (await app.request(base + ".json")).json()) as {
      projects: {
        key: string;
        primary: {
          id: string;
          publicSource: string;
          contracts: Record<string, { state: string }>;
          fragment: { project: Record<string, unknown> };
        };
        other?: { id: string };
      }[];
    };
    expect(report.projects).toHaveLength(12);
    for (const c of report.projects) {
      expect(html).toContain('href="#' + c.key + '"');
      expect(Object.keys(c.primary.contracts)).toHaveLength(18);
      expect(c.primary.contracts.Full_List?.state).toBe("Incomplete");
      expect(c.primary.fragment.project.project_id).toBeUndefined();
    }
    expect(
      report.projects.filter((c) =>
        c.primary.publicSource.startsWith("https://observer.climateactiondata.org/api/v2/project/"),
      ),
    ).toHaveLength(11);
    expect(report.projects.find((c) => c.key === "delta")?.primary.publicSource).toContain(
      "registry.verra.org",
    );
    expect(report.projects.find((c) => c.key === "colorados")?.other?.id).toBe("822");
    expect(report.projects.find((c) => c.key === "pet")?.primary.contracts.Issuances?.state).toBe(
      "No data",
    );
  });

  it("serves the real CAD Trust comparison and matching downloads without database access", async () => {
    const app = appWith();
    const root = await app.request("/atlas/");
    expect(await root.text()).toContain("/atlas/cad-trust/comparison.html");
    const page = await app.request("/atlas/cad-trust/comparison.html");
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(page.headers.get("content-security-policy")).toBe(atlasCsp(false));
    const html = await page.text();
    expect(html).toContain("The registry has not published this mapping");
    expect(html).toContain("needs more information than the dashboard provides");
    expect(html).toContain("a global project ID and the registration date");
    expect(html).toContain("Which project details can we transfer from CAD Trust to CDOP?");
    expect(html).toContain("29 fields in the Asia Carbon Institute record");
    expect(html).toContain("32 rows below");
    expect(html.match(/<summary>Field names<\/summary>/g)).toHaveLength(32);
    expect(html).not.toContain("<script");
    expect(html).toContain("../review.html#mapping");
    expect(html).toContain('id="field-details"');
    expect(html).toContain('id="proposed"');
    expect(html.match(/<tr class="included/g)).toHaveLength(9);
    expect(html.match(/<tr class="[^"]+ proposed"/g)).toHaveLength(3);
    for (const name of [
      "mapping.svg",
      "cad-trust-source.json",
      "cdop-fragment.json",
      "mapping-report.json",
      "source-location.geojson",
    ]) {
      expect(html).toContain(`href="${name}"`);
      const response = await app.request(`/atlas/cad-trust/${name}`);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe(
        readFileSync(new URL(`../../../examples/cad-trust/0.3.0/${name}`, import.meta.url), "utf8"),
      );
    }
  });
  it("keeps the three issuance examples traceable and distinct from the registration baseline", async () => {
    const app = appWith();
    const page = await (await app.request("/atlas/cad-trust/comparison.html")).text();
    for (const [slug, id, rowCount, retired] of [
      ["verra-1582", "1582", 20, 61629],
      ["cercarbono-67", "67", 54, 7659],
      ["cats-p160339", "P160339", 2, 19322],
    ] as const) {
      expect(page).toContain(`href="${slug}.html"`);
      const detail = await (await app.request(`/atlas/cad-trust/${slug}.html`)).text();
      expect(detail).toContain(`href="${slug}.json"`);
      expect(detail).toContain("https://data.climateactiondata.org/issuance?id=");
      expect(detail).not.toContain("<script");
      expect(detail).toContain("Which project details can we transfer from CAD Trust to CDOP?");
      expect(detail).toContain("What happened to this batch");
      expect(detail).toContain("What period does the dashboard show?");
      const report = await app.request(`/atlas/cad-trust/${slug}.json`);
      expect(await report.json()).toMatchObject({
        observations: { registryId: id },
        checks: { issuanceRowCount: rowCount, sampleRetired: retired },
        fragment: { project_registry_history: { registrations: [{ registry_project_id: id }] } },
        fullListValid: false,
      });
    }
  });
  it("separates Ghana dashboard mappings from v2 identifiers and FCPF reports", async () => {
    const app = appWith();
    const url = "/atlas/cad-trust/cats-p160339";
    const html = await (await app.request(url + ".html")).text();
    const report = (await (await app.request(url + ".json")).json()) as {
      rows: { sourceField: string }[];
      fragment: { project: { verification: unknown[] }; registry: unknown; vvb: unknown };
      supplementaryEvidence: unknown;
    };
    const { fragment, rows, supplementaryEvidence } = report;
    expect(fragment.registry).toEqual({ registry_website: "https://cats.worldbank.org/" });
    expect(fragment).not.toHaveProperty(
      "project_registry_history.registrations.0.registry_project_link",
    );
    expect(fragment.vvb).toEqual({ name: "SCS Global Services", vvb_type: ["Verification body"] });
    expect(fragment.project).not.toHaveProperty("validation");
    expect(fragment.project.verification).toEqual([
      {
        verification_reporting_period_start: "2020-01-01",
        verification_reporting_period_end: "2021-12-31",
      },
    ]);
    for (const sourceField of ["validationBody", "validationDate"]) {
      expect(rows.find((r) => r.sourceField === sourceField)).toMatchObject({
        decision: "Missing source value",
        emitted: false,
        fieldValid: null,
      });
    }
    for (const sourceField of ["registry", "methodology"]) {
      expect(rows.find((r) => r.sourceField === sourceField)).toMatchObject({
        decision: "Blocked by vocabulary",
        emitted: false,
        fieldValid: false,
      });
    }
    expect(supplementaryEvidence).toMatchObject({
      observer: {
        verificationId: "VER00010",
        issuanceId: "ISS00011",
        methodologyCode: "01-FCPF",
        methodologyVersion: null,
      },
      reports: {
        verification: { frameworkVersion: "3", verifiedReductionsTCO2e: 4413741, fcpfERs: 3379161 },
      },
    });
    expect(html).toContain("No source value to check");
    expect(html).toContain('href="v2.html#cats-p160339"');
    const v2 = (await (await app.request("/atlas/cad-trust/v2.json")).json()) as {
      results: { id: string; cdop?: { fragment: unknown; checks: unknown[] } }[];
    };
    const cdop = v2.results.find((r) => r.id === "cats-p160339")?.cdop;
    expect(cdop?.fragment).toMatchObject({
      registry: { registry_website: "https://catsweb.worldbank.org/" },
      vvb: fragment.vvb,
    });
    expect(cdop?.checks).toContainEqual(
      expect.objectContaining({
        target: "methodology.details.methodology_name",
        value: "FCPF Carbon Fund Methodological Framework",
        result: "Rejected",
      }),
    );
  });
  it("links the six CAD Trust quantities to the Verra serials in dashboard order", async () => {
    const app = appWith();
    const url = "/atlas/cad-trust/verra-1582";
    const html = await (await app.request(url + ".html")).text();
    const {
      registryTrace: trace,
      observations,
      fragment,
    } = (await (await app.request(url + ".json")).json()) as {
      registryTrace: {
        url: string;
        issuance: unknown;
        retirements: {
          quantity: number;
          serial: string;
          beneficialOwner: string;
          retirementReason: string;
          retirementReasonDetails: string;
        }[];
        ownerTotals: unknown;
        activeHoldings: { serial: string }[];
        checks: unknown;
      };
      observations: { sample: { retirements: number[] } };
      fragment: unknown;
    };
    expect(html).toContain('id="serials"');
    expect(html).toContain(trace.url);
    expect(trace.issuance).toMatchObject({
      date: "2023-07-05",
      quantity: 106967,
      start: 691620083,
      end: 691727049,
    });
    expect(trace.retirements.map((r) => r.quantity)).toEqual(observations.sample.retirements);
    expect(trace.retirements).toHaveLength(6);
    expect(trace.retirements[0]).toMatchObject({
      date: "2025-08-07",
      quantity: 2140,
      start: 691692432,
      end: 691694571,
    });
    expect(trace.ownerTotals).toEqual([
      { name: "CO2 Advisor", credits: 60000, entries: 5 },
      { name: "Sunshine Coast Airport", credits: 1629, entries: 1 },
    ]);
    for (const row of trace.retirements) {
      if (row.quantity === 1629) {
        expect(row.beneficialOwner).toBe("Sunshine Coast Airport");
        expect(row.retirementReason).toBe("Environmental Benefit");
        expect(row.retirementReasonDetails).toContain("ACI Carbon Accreditation Scheme");
      } else {
        expect(row.beneficialOwner).toContain(
          row.quantity === 10000 ? "CO_2023_1001" : "CO_2023_701",
        );
        expect(row.retirementReason).toBe("Retirement for Person or Organization");
        expect(row.retirementReasonDetails).toBe(row.beneficialOwner);
      }
      expect(html).toContain(row.retirementReason);
      expect(html).toContain(row.retirementReasonDetails);
    }
    expect(html).toContain("Unit Retirement Beneficiary");
    expect(html).toContain("CAD-Trust-Version-2.0-Technical-Report.pdf#page=38");
    expect(html).toContain('id="uk-reports"');
    expect(html).toContain("Project Name, Vintage, Serial Number, Verifier, Units, Unit Type");
    for (const code of ["wcc", "pc"])
      expect(html).toContain("https://registry.spglobal.com/uklandcarbonregistry/public/" + code);
    expect(trace.activeHoldings).toHaveLength(4);
    expect(trace.checks).toMatchObject({ activeCredits: 45338, coveredCredits: 106967 });
    for (const row of [...trace.retirements, ...trace.activeHoldings]) {
      expect(html).toContain(row.serial);
      expect(row.serial).toMatch(/^15411-.*-1582-01012022-30062022-0$/);
    }
    expect(fragment).not.toHaveProperty("unit");
  });
  it("without a Mapbox token, is served from this origin only, like /docs", async () => {
    const app = appWith();
    expect((await app.request("/atlas")).headers.get("location")).toBe("/atlas/");
    const res = await app.request("/atlas/");
    expect(res.status).toBe(200);
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toBe(atlasCsp(false));
    expect(directive(csp, "script-src")).toBe("script-src 'self'");
    expect(directive(csp, "connect-src")).toBe("connect-src 'self'");
    expect(csp).not.toContain("mapbox");
    const html = await res.text();
    expect(html.match(/(?:src|href)="https?:\/\/[^"]+"/g) ?? []).toEqual([]);
    expect(html).not.toMatch(/ on[a-z]+="/);
    expect(html).not.toContain("cdop-mapbox-token");
    expect(html).toContain('src="/atlas/atlas.js"');
  });

  it("with a public token, adds Mapbox's origins on this page only, and loads Mapbox GL JS pinned by SRI", async () => {
    const app = appWith("pk.test-token");
    const res = await app.request("/atlas/");
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(directive(csp, "default-src")).toBe("default-src 'self'");
    expect(directive(csp, "script-src")).toBe("script-src 'self' https://api.mapbox.com");
    expect(directive(csp, "connect-src")).toBe(
      "connect-src 'self' https://api.mapbox.com https://*.tiles.mapbox.com https://events.mapbox.com",
    );
    // Every origin the policy names is Mapbox's.
    const origins = csp.match(/https:\/\/[^\s;]+/g) ?? [];
    expect(origins.every((o) => /^https:\/\/([a-z*]+\.)*mapbox\.com$/.test(o))).toBe(true);
    // Mapbox checks URL-restricted tokens against the Referer, so the page sends its origin.
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");

    const html = await res.text();
    expect(html).toContain('<meta name="cdop-mapbox-token" content="pk.test-token" />');
    const external = html.match(/<(?:script|link)[^>]+(?:src|href)="https:\/\/[^"]+"[^>]*>/g) ?? [];
    expect(external).toHaveLength(2);
    for (const tag of external) {
      expect(tag).toMatch(
        /(?:src|href)="https:\/\/api\.mapbox\.com\/mapbox-gl-js\/v\d+\.\d+\.\d+\//,
      );
      expect(tag).toMatch(/integrity="sha384-[A-Za-z0-9+/]{64}"/);
      expect(tag).toContain('crossorigin="anonymous"');
    }
    expect(html).toContain(MAPBOX_GL.script.integrity);
    expect(MAPBOX_GL.script.href).toContain(`/v${MAPBOX_GL.version}/`);
    expect(MAPBOX_GL.stylesheet.href).toContain(`/v${MAPBOX_GL.version}/`);

    // The exception is scoped: the other bundled UIs keep the self-only policy.
    for (const page of ["/docs/", "/explorer/"]) {
      const other = (await app.request(page)).headers.get("content-security-policy") ?? "";
      expect(other, page).not.toContain("mapbox");
    }
  });

  it("enables optional analytics on all three UIs without loading remote scripts", async () => {
    const app = appWith(undefined, {
      RYBBIT_ORIGIN: "https://analytics.example",
      RYBBIT_SITE_ID: "5",
    });
    for (const page of ["/atlas/", "/docs/", "/explorer/"]) {
      const res = await app.request(page);
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).toContain('src="/analytics.js"');
      expect(html).toContain('data-endpoint="https://analytics.example/api/track"');
      const csp = res.headers.get("content-security-policy") ?? "";
      // /docs adds its pages' inline-script hashes and WebAssembly for search, but no remote source.
      const scriptSources = directive(csp, "script-src").split(" ").slice(1);
      expect(scriptSources, page).toContain("'self'");
      expect(
        scriptSources.filter(
          (source) => !/^'(self|wasm-unsafe-eval|sha256-[A-Za-z0-9+/]+=*)'$/.test(source),
        ),
        page,
      ).toEqual([]);
      expect(directive(csp, "connect-src")).toBe("connect-src 'self' https://analytics.example");
    }
    const asset = await app.request("/analytics.js");
    expect(asset.status).toBe(200);
    expect(asset.headers.get("content-type")).toContain("javascript");
    const disabled = await appWith().request("/atlas/");
    expect(await disabled.text()).not.toContain('src="/analytics.js"');
  });

  it("never puts a secret Mapbox token in the page", async () => {
    expect(publicMapboxToken("sk.eyJ1IjoieCJ9.secret")).toBeUndefined();
    expect(publicMapboxToken('pk.abc" onload="x')).toBeUndefined();
    expect(publicMapboxToken("pk.eyJ1IjoieCJ9.abc-_")).toBe("pk.eyJ1IjoieCJ9.abc-_");
    const res = await appWith("sk.eyJ1IjoieCJ9.secret").request("/atlas/");
    const html = await res.text();
    expect(html).not.toContain("sk.");
    expect(html).not.toContain("api.mapbox.com");
    expect(res.headers.get("content-security-policy")).toBe(atlasCsp(false));
  });

  it("serves its scripts and styles itself, and they name no other origin", async () => {
    const app = appWith();
    const files = readdirSync(atlasDir).filter((f) => /\.(js|css)$/.test(f));
    expect(files).toEqual(
      expect.arrayContaining([
        "atlas.js",
        "atlas.css",
        "hal.js",
        "map.js",
        "charts.js",
        "countries.js",
      ]),
    );
    for (const file of files) {
      const res = await app.request(`/atlas/${file}`);
      expect(res.status, file).toBe(200);
      expect(res.headers.get("content-type"), file).toMatch(
        file.endsWith(".css") ? /^text\/css/ : /javascript/,
      );
      expect(res.headers.get("content-security-policy"), file).toBeTruthy();
      // The SVG namespace is an identifier, not a request.
      const text = (await res.text()).replaceAll("http://www.w3.org/2000/svg", "");
      expect(text.match(/https?:\/\/[^\s"'`)]+/g) ?? [], file).toEqual([]);
      expect(text, file).toBe(
        readFileSync(path.join(atlasDir, file), "utf8").replaceAll(
          "http://www.w3.org/2000/svg",
          "",
        ),
      );
    }
  });
});
