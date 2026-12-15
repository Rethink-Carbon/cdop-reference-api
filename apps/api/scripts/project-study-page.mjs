import { catsName, catsNote, versionPath } from "./cad-trust-fields.mjs";
import { linksFor } from "./feedback-projects.mjs";
const h = (v) =>
  String(v ?? "—")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const fmt = (v) => (typeof v === "number" ? v.toLocaleString("en-GB") : v);
const raw = (value) => "<pre>" + h(JSON.stringify(value, null, 2)) + "</pre>";
const link = (url, text) => '<a href="' + h(url) + '">' + h(text) + "</a>";
const disclosure = (label, content) =>
  "<details><summary>" + h(label) + "</summary>" + content + "</details>";
const table = (headers, rows) =>
  '<div class="scroll" tabindex="0"><table><thead><tr>' +
  headers.map((c) => '<th scope="col">' + h(c) + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map(
      (r) =>
        "<tr>" +
        r
          .map((v, i) =>
            i
              ? '<td data-label="' + h(headers[i]) + '">' + h(v) + "</td>"
              : '<th scope="row" data-label="' + h(headers[i]) + '">' + h(v) + "</th>",
          )
          .join("") +
        "</tr>",
    )
    .join("") +
  "</tbody></table></div>";
const guide = {
  Full_List: "Full document",
  Co_Benefits: "Co-benefits",
  VVB: "Validation and verification body",
  Durability_Permanence: "Durability and permanence",
  Labels_Certifications: "Labels and certifications",
};
const label = (k) =>
  guide[k] ??
  k
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/^./, (x) => x.toUpperCase());
function fields(entries) {
  return table(
    ["Source", "Value", "CDOP field", "Result", "Notes"],
    entries.map((f) => [
      f.from,
      Array.isArray(f.value) ? f.value.join(", ") : f.value,
      f.path,
      f.decision,
      f.why,
    ]),
  );
}
function stats(s) {
  const r = s.raw;
  if (s.key === "delta")
    return [
      ["Issued VCUs", fmt(r.issued)],
      ["Active", fmt(r.active)],
      ["Retired", fmt(r.retired)],
      ["Buffer contributions", fmt(r.buffer)],
    ];
  return [
    ["Validations", s.counts.validation],
    ["Verifications", s.counts.verification],
    ["Issuances", s.counts.issuance],
    ["Unit records", s.counts.unit],
  ];
}
const states = (s) =>
  Object.entries(s.contracts).sort(([a], [b]) =>
    a === "Full_List" ? -1 : b === "Full_List" ? 1 : a.localeCompare(b),
  );
function linkType(s) {
  if (s.fragment.registry?.registry_website) return "Registry website";
  return s.fragment.project_registry_history.registrations[0].registry_project_link
    ? "Project page"
    : "Shared documents held for review";
}
function statusLabel(s) {
  const status = s.fragment.project.status?.[0]?.project_status;
  return status ? status + " (proposed)" : "No exact status. Original retained.";
}
function methodVersion(s) {
  const labels = s.fields.filter((f) => f.path === versionPath && f.value != null);
  if (!labels.length) return "No version supplied";
  return labels
    .map((f) => (f.decision === "Mapped" ? f.value : f.from + " · " + f.value + " (review)"))
    .join(" / ");
}
function bodySummary(s) {
  const body = s.fragment.vvb;
  if (body) return body.vvb_type.join(" and ") + " · " + body.name;
  return s.fields.some((f) => f.path === "vvb.name")
    ? "Separate organisations under review"
    : "No organisation supplied";
}
function core(s) {
  const rows = states(s).map(([key, v]) => [
    label(key),
    v.state,
    v.state === "No data"
      ? "No mapped fields"
      : v.state === "Pass"
        ? key === "Issuances"
          ? "Issue dates only"
          : "Duration only"
        : v.errors[0],
  ]);
  const rawErrors = Object.fromEntries(states(s).map(([k, v]) => [k, { ...v }]));
  const source = s.key === "delta";
  const unitRows = source
    ? []
    : s.raw.unit.map((u, i) => [
        u.unitSerialId,
        u.unitVintageYear,
        fmt(u.unitCount),
        u.unitStatus,
        u.unitStatusReason,
        s.units[i].range,
        u.unitRetirementBeneficiary,
      ]);
  const periods = source
    ? []
    : s.raw.verification.map((v) => [
        v.verificationId,
        v.verificationStartDate,
        v.verificationEndDate,
        v.verificationBody,
        s.raw.issuance
          .filter((i) => i.cadTrustVerificationId === v.cadTrustVerificationId)
          .map((i) => i.issuanceDate ?? "Date unknown")
          .join(", ") || "None linked",
      ]);
  const checks = s.fields.filter((f) => f.decision === "Rejected");
  const names = [...new Set(checks.map((f) => String(f.value)))].slice(0, 4);
  return `<div class="source">${link(s.publicSource, source ? "Verra project record ↗" : "CAD Trust v2 record ↗")}${source ? link(s.raw.background, "Verra case study ↗") : s.link.startsWith("https://") ? link(s.link, linkType(s) + " ↗") : ""}</div>
 <dl class="stats">${stats(s)
   .map(([k, v]) => "<div><dt>" + h(k) + "</dt><dd>" + h(v) + "</dd></div>")
   .join("")}</dl>
 <p class="muted">${source ? "Verra shows project totals. We have no v2 event rows for this project." : "Counts refer to linked records in the snapshot. Zero means none were returned."}</p>
 <div class="plain">${table(
   ["What we checked", "Source value", "What CDOP can use"],
   [
     ["Project ID", s.id, "Registry reference only. Global identity remains open."],
     [
       "Registry",
       s.registry,
       s.fragment.project_registry_history.registrations[0].registry_name ??
         "No exact registry label",
     ],
     ["Registry link", s.link, linkType(s)],
     ["Status", s.status, statusLabel(s)],
     [
       "Methodology",
       source
         ? s.raw.method
         : s.raw.methodology.map((m) => m.methodologyCode).join(" / ") || "None linked",
       s.fragment.methodology?.details?.methodology_code ??
         (s.counts.methodology > 1
           ? "Multiple methods. Keep their separate links."
           : "No confirmed code"),
     ],
     [
       "Methodology version",
       methodVersion(s),
       s.fragment.methodology_version
         ? "Label only. Version ID unconfirmed."
         : "No single version mapped.",
     ],
     [
       "Validation and verification",
       bodySummary(s),
       s.fragment.vvb ? "Name and role mapped. VVB ID missing." : "No single body mapped.",
     ],
     [
       "Issuances",
       source ? "Aggregate only" : s.counts.issuance + " linked",
       s.contracts.Issuances.state === "Pass"
         ? "Dates pass. Volumes and global batch IDs remain unconfirmed."
         : "No issuance rows mapped.",
     ],
     [
       "Complete CDOP document",
       "Partial public record",
       "Incomplete. Missing required disclosures and other evidence.",
     ],
   ],
 )}</div>
 ${s.registry === catsName ? `<p>${h(catsNote)}</p>` : ""}
 ${names.length ? `<p><strong>Where the wording differs</strong><br>${names.map((x) => "<code>" + h(x) + "</code>").join(" ")}</p>` : ""}
 ${periods.length ? disclosure("Verification periods and issue dates", table(["Verification", "From", "To", "Verifier", "Issue dates"], periods) + "<p>The observer gives local references and CAD Trust UUIDs. Their global scope needs confirmation. The saved events lack report URLs and audited quantities. CDOP has separate fields for each.</p>") : ""}
 ${
   unitRows.length
     ? disclosure(
         "Serial numbers and retirement evidence",
         table(
           ["Serial", "Vintage", "Unit count", "Status", "Reason", "Block check", "Beneficiary"],
           unitRows,
         ) +
           "<p>We checked the inclusive length of numeric ranges. Text endpoints stay in their original format. A matching length does not establish ownership or an unbroken chain.</p>",
       )
     : ""
 }
 ${disclosure("Results for all 18 CDOP documents", "<p>Pass means the populated fields satisfy the published schema. No data means we could not supply any fields for that document. Neither confirms that an event happened.</p>" + table(["Document", "Result", "Example or scope"], rows) + disclosure("All validation messages", raw(rawErrors)))}
 ${disclosure(
   "Field-by-field comparison",
   "<p>Mapped values are in the proposed CDOP extract. Rejected values fail the target field. Review means the type fits but the meaning needs confirmation. Separate values stay with the source. “Not supplied” means the saved source gave no value to test.</p>" +
     fields(s.fields) +
     s.units
       .map((u, i) =>
         disclosure("Unit " + s.raw.unit[i].unitSerialId, fields(u.rows) + raw(u.fragment)),
       )
       .join(""),
 )}
 ${disclosure("Source data and proposed CDOP fields", "<h4>Selected source evidence</h4>" + raw(s.raw) + "<h4>Proposed CDOP project data</h4><p>Unit records are checked individually. Their CDOP fields are under the field comparison.</p>" + raw(s.fragment))}
 `;
}
function article(c) {
  const p = c.primary;
  return `<article id="${c.key}"><div class="overline">${h(c.place)} · ${h(p.registry)} · ${h(c.id)}</div>
 <h2>${h(p.name)}</h2><p class="question">${h(c.why)}</p>
 <p>${h(c.finding)}</p><div class="ask">${h(c.ask)}</div>
 ${c.context ? link(c.context, "UNFCCC project page ↗") : ""}
 ${disclosure(
   "Related feedback and project findings",
   linksFor(c.key)
     .map((x) => `<p>${link("../feedback.html#" + x.id, x.id)} · ${h(x.text)}</p>`)
     .join(""),
 )}
 ${core(p)}
 ${c.other ? disclosure("Compare the separate CDM 822 record", "<p>The title matches. We have no shared global ID. Both sets of events remain separate.</p>" + core(c.other)) : ""}
 <a class="back" href="#projects">↑ Project list</a></article>`;
}
function values(c) {
  const p = c.primary,
    v = p.counts,
    reg = p.fragment.project_registry_history.registrations[0];
  return Object.fromEntries([
    ["Country", c.place],
    ["Source", p.key === "delta" ? "Verra registry" : "CAD Trust v2"],
    ["Registry label", p.registry],
    ["Registry ID", p.id],
    ["Activity", c.activity],
    ["Source status", p.status],
    ["CDOP status", statusLabel(p)],
    ["Registry link", linkType(p)],
    ["Methodology version", methodVersion(p)],
    ["Validation and verification bodies", bodySummary(p)],
    ["CDOP registry", reg.registry_name ?? "No exact match"],
    ["Methodologies", v.methodology ?? "1 shown"],
    ["Validations", v.validation ?? "Reports listed"],
    ["Verifications", v.verification ?? "Reports listed"],
    ["Issuances", v.issuance ?? "Totals only"],
    ["Unit rows", v.unit ?? "Totals only"],
    ["What needs checking", c.ask],
    ...states(p).map(([k, v]) => ["CDOP · " + label(k), v.state]),
  ]);
}
export function renderStudy({ projects }) {
  const options = projects
    .map((c) => '<option value="' + c.key + '">' + h(c.title) + "</option>")
    .join("");
  const matrix = Object.keys(values(projects[0]))
    .map(
      (k, i) =>
        '<tr><th scope="row">' +
        h(k) +
        "</th>" +
        projects
          .map(
            (c, j) =>
              '<td data-key="' +
              c.key +
              '" ' +
              (j > 1 ? "hidden" : "") +
              ">" +
              h(Object.values(values(c))[i]) +
              "</td>",
          )
          .join("") +
        "</tr>",
    )
    .join("");
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Public projects and CDOP v3 · Rethink Carbon</title><link rel="icon" href="data:,"><link href="projects.css" rel="stylesheet"><script defer src="projects.js"></script></head>
 <body id="top"><header><nav><a class="brand" href="/"><strong>rethink<b>.</b></strong> cdop.rethinkcarbon.co.uk</a><a href="#projects">Projects</a><a href="#compare">Compare two</a><a href="#method">Method</a><a href="v2.html">UK trials</a></nav></header>
 <main><div class="overline">CDOP v3.0.0 &nbsp; / &nbsp; 14 December 2026</div><h1>How well do public records fit CDOP?</h1>
 <p class="lead">We chose 12 projects in 11 countries to test questions about identity, dates and credit ownership. Eleven came from CAD Trust’s public v2 observer. We checked Delta Blue Carbon directly with Verra.</p>
 <div class="intro"><div><strong>What came through?</strong><p>All 12 names and local IDs fit. Six projects supplied issue dates that pass the Issuances schema, even without batch volumes.</p></div><div><strong>What’s missing?</strong><p>None of these extracts meets the full CDOP requirements. We would still need evidence such as legal declarations and a project boundary file.</p></div></div>
 <section id="projects"><h2>Choose a project</h2><p>Each link opens the reason for choosing the project, our findings and the underlying records.</p>
 <div class="cards">${projects.map((c, i) => `<a class="card" href="#${c.key}"><small>${String(i + 1).padStart(2, "0")} · ${h(c.place)}</small><strong>${h(c.title)} ↗</strong><span>${h(c.activity)}</span><em>${h(c.primary.registry)} · ${h(c.id)}</em></a>`).join("")}</div></section>
 <section id="compare" class="panel"><h2>Compare two projects</h2><p>We use matching status labels provisionally. Their meanings still need confirmation. The document checks follow the source details.</p>
 <div class="selects"><label>First project<select id="first">${options}</select></label><label>Second project<select id="second">${options.replace('value="baudo"', 'value="baudo" selected')}</select></label></div>
 <div class="compare"><table><thead><tr><th scope="col">Field or document</th>${projects.map((c, j) => '<th data-key="' + c.key + '" scope="col" ' + (j > 1 ? "hidden" : "") + '><a href="#' + c.key + '">' + h(c.title) + "</a></th>").join("")}</tr></thead><tbody>${matrix}</tbody></table></div><a class="back" href="#projects">↑ Project list</a></section>
 ${projects.map(article).join("")}
 <section class="panel" id="method"><h2>How we checked the records</h2>
 <p>We chose these examples for specific differences in the data. They do not measure a registry’s overall quality. The twelve cases use eleven CAD Trust projects and a direct Verra record. We also checked CDM 822 separately to investigate a possible match to Carbono 217 in Chile. We never combined the two histories.</p>
 <p>We followed project, verification, issuance and unit IDs on the <a href="https://observer.climateactiondata.org/api/v2/project?page=1&amp;limit=1">public v2 observer</a>. We did not infer ownership from participants, registration from a status date or a retirement from a balance. Long descriptions are excerpts. We left out current owner names on units.</p>
 <p>We checked candidate fields with Ajv and format checks against <a href="https://github.com/Carbon-Data-Open-Protocol/Carbon-Data-Open-Protocol/tree/v3.0.0/json_schema">all 18 CDOP v3.0.0 schemas</a>. We kept only declared fields for each document and checked each unit separately. Identical inputs were counted once per document. Where multiple methodologies compete for one slot, we kept them separate.</p>
 <p>Incomplete means the proposed extract failed validation. No data means there was nothing to test for that document, even if an empty object would pass. A passing document can still lack quantities or links that matter to the user. The comparisons are read-only and separate from synthetic projects.</p>
 <p><a href="projects.json" download>Download the evidence and validation results (JSON)</a> · <a href="comparison.html">Earlier dashboard review</a> · <a href="v2.html#uk">Woodland and peatland trials</a></p>
 </section></main></body></html>\n`;
}
