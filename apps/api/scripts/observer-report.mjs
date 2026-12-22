const escape = (value) =>
  String(value ?? "—")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const number = (n) => n.toLocaleString("en-GB");
const data = (v) => "<pre>" + escape(JSON.stringify(v, null, 2)) + "</pre>";
const link = (url, label) => '<a href="' + escape(url) + '">' + escape(label) + "</a>";
const fold = (title, body) =>
  "<details><summary>" + escape(title) + "</summary>" + body + "</details>";
const table = (heads, rows, { fieldChecks = false } = {}) =>
  `<div class="scroll"><table${fieldChecks ? ' class="cdop-checks"' : ""}><thead><tr>` +
  heads.map((h) => '<th scope="col">' + escape(h) + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map(
      (row) =>
        "<tr>" +
        row
          .map((v, i) => {
            const value = escape(v);
            if (!fieldChecks) return "<td>" + value + "</td>";
            const content = i === 2 ? value.replaceAll(".", ".<wbr>") : value;
            return `<td data-label="${escape(heads[i])}">${content}</td>`;
          })
          .join("") +
        "</tr>",
    )
    .join("") +
  "</tbody></table></div>";
function evidence(r) {
  const { cdop, cad } = r;
  return (
    fold(
      "CAD Trust field checks",
      "<p>We checked populated rows against v2.0.2 field definitions and the observer’s allowed values. A blank foreign key in a UK example means the related CAD Trust record has yet to be created.</p>" +
        table(
          ["Field", "Source or proposed value", "Result"],
          cad.map((c) => [c.field, c.value, c.result]),
        ) +
        (r.alternatives
          ? "<h3>Possible broader categories</h3><p>These values pass the list checks. The programme would need to agree that they mean the same thing.</p>" +
            table(
              ["Field", "Possible value", "Result"],
              r.alternatives.map((x) => [x.field, x.value, x.result]),
            )
          : ""),
    ) +
    cdopEvidence(cdop) +
    fold(
      "Original evidence and proposed mappings",
      "<h3>" +
        (r.local ? "UK registry observations" : "Observer records for this project") +
        "</h3>" +
        data(r.local || r.records) +
        (r.local
          ? "<h3>Proposed CAD Trust fields</h3>" + data(r.proposed)
          : "<h3>Earlier dashboard figures</h3>" + data(r.previous)) +
        "<h3>Partial CDOP document</h3>" +
        data(cdop.fragment),
    )
  );
}
function cdopEvidence(cdop) {
  return (
    fold(
      "CDOP field checks",
      "<p>Included values passed their individual checks. We held back values where the meaning is uncertain. Rejected values failed the target field’s own rules. “Not supplied” means the saved source gave no value to test. Matching project statuses are provisional.</p>" +
        table(
          ["Source", "Value", "CDOP field", "Result", "Reason"],
          cdop.checks.map((c) => [c.source, c.value, c.target, c.result, c.note]),
          { fieldChecks: true },
        ),
    ) +
    fold(
      "Why the CDOP document is incomplete",
      "<p>Each row below is a validation message for our partial document. Several messages can stem from one missing record.</p>" +
        table(
          ["Location", "Validation message"],
          cdop.errors.map((e) => [e.path || "Document", e.detail]),
        ),
    )
  );
}
function demo({ results }) {
  const notes = {
    aci: `The dashboard said Registered. The demo gives ACI 1 the status <strong>Listed</strong> dated 29 August 2024 and identifies αCC Protocol version 1.1. It has no validation, verification, issuance or unit rows. We kept all three project types and left the earlier status and timestamp in the <a href="comparison.html#baseline">dashboard comparison</a>.`,
    "verra-1582": `For issuance <strong>VCS1582-15411</strong>, all six retired ranges (61,629 credits) and four held ranges (45,338) match <a href="verra-1582.html#serials">Verra’s serials</a>. The 106,967 credits cover January to June 2022. The separate July to December issuance is excluded from this sample.`,
    "cercarbono-67": `The three issuances for 2018–20 total 618,507 units, matching the earlier dashboard total. They share one verification covering all three years. The demo also covers 2021–24. We kept the single 2018 event from the <a href="#cercarbono-67">public observer</a> separate. Certified has no exact CDOP status.`,
    "cats-p160339": `The demo marks 24,882 units as Retired. The <a href="#cats-p160339">earlier public record</a> marked the same quantity Held with a retirement reason. Held and Buffer together account for the dashboard’s remaining 5,677,903 units. The demo serials are placeholders, so we excluded them from the mapping.`,
  };
  return `<section id="demo"><small>21 December 2026 · CAD Trust v2 demo</small>
  <h2>Four projects from public registry sources</h2>
  <p>CAD Trust supplied these examples for testing. They show how to map the records to CDOP v3. The <a href="#matches">14 December public search</a> is a separate snapshot. All four project mappings are partial.</p>
  ${table(
    [
      "Project ID",
      "Verifications",
      "Issuances",
      "Unit rows",
      "Held",
      "Retired",
      "Buffer",
      "Total units",
    ],
    results.map(({ id, records, counts }) => [
      id,
      records.verification.length,
      records.issuance.length,
      counts.rows,
      ...[counts.Held, counts.Retired, counts.Buffer, counts.total].map(number),
    ]),
  )}
  <p>We summed the units by status. The verification records give no audited volumes. <a href="v2.json" download>Download the mappings and checks (JSON)</a>.</p>
  ${results.map((r) => link("#demo-" + r.slug, r.id)).join(" · ")}</section>
  ${results
    .map((r) => {
      const { id, slug, records, sample } = r;
      const p = records.project[0];
      return `<section id="demo-${slug}"><small>v2 demo · ${escape(p.projectRegistryName)} · ${escape(records.location[0].locationCountry)}</small>
    <h2>${escape(id)} · ${escape(p.projectStatus)}</h2>
    <p>${escape(p.projectName)}<br>Earlier dashboard ID ${escape(r.dashboardRegistryId)} · ${escape(r.dashboardStatus)}</p>
    <p>${notes[slug]}</p>
    ${
      sample
        ? `<h3>Which verification covers this batch?</h3>
    <p>The verification by Carbon Check (India) Private Limited covers 1 April 2021 to 30 June 2022. Issuances 15410 and 15411 together account for ${number(sample.linkedQuantity)} units, matching the <a href="verra-1582.html#monitoring">monitoring report</a>. The verification record supplies neither an audited quantity nor a report URL.</p>
    ${fold(
      "Ten serial ranges in issuance 15411",
      table(
        ["Registry serial", "Units", "Demo status", "Status date"],
        records.issuance
          .find((i) => i.issuanceId === sample.issuanceId)
          .blocks.map((b) => [b.unitSerialId, number(b.unitCount), b.unitStatus, b.unitStatusDate]),
      ) +
        "<p>Each block has its own CDOP fragment in the download. We left Held unmapped because CDOP has no exact match.</p>",
    )}`
        : ""
    }
    ${
      records.issuance.length
        ? fold(
            "Issuances and verification periods",
            table(
              ["Issuance", "Issued on", "Verification", "Period", "Held", "Retired", "Buffer"],
              records.issuance.map((i) => {
                const v = records.verification.find((v) => v.verificationId === i.verificationId);
                return [
                  i.issuanceId,
                  i.issuanceDate,
                  i.verificationId,
                  v.verificationStartDate + " to " + v.verificationEndDate,
                  number(i.quantities.Held),
                  number(i.quantities.Retired),
                  number(i.quantities.Buffer),
                ];
              }),
            ),
          )
        : ""
    }
    ${cdopEvidence(r.cdop)}
    ${fold("Partial CDOP project document", data(r.cdop.fragment))}</section>`;
    })
    .join("")}`;
}
function observer(r, base) {
  const { records, id, search } = r;
  const gh = id === "cats-p160339";
  const p = records.project[0];
  return `<section id="${id}"><small>Public observer · 14 December 2026 · ${gh ? "CATS P160339 · Ghana" : "Cercarbono 67 · Colombia"}</small>
 <h2>${escape(p.projectName)}</h2><p>${link(base + "project/" + p.cadTrustProjectId, "Open the v2 record")} · ${link("https://data.climateactiondata.org/project?id=" + search.dashboardId, "Dashboard record")}</p>
 ${
   gh
     ? `<p>Two blocks add up to the 24,882 units shown as retired on the dashboard. In v2 both are marked <strong>Held</strong>, with retirement given as the reason. Until CATS confirms how to interpret this, we have left retirement status out of CDOP.</p>
 ${table(
   ["Serial ID", "Vintage", "Quantity", "Status", "Reason"],
   records.unit.map((v) => [
     v.unitSerialId,
     v.unitVintageYear,
     number(v.unitCount),
     v.unitStatus,
     v.unitStatusReason,
   ]),
 )}
 <p>The other four rows have zero units and end one number before they start. We kept them in the evidence. These six rows cannot establish the dashboard’s full issued total of 5,702,785.</p>
 <p>CDOP accepts “Registered” as a label. Its meaning still needs confirmation. The correct CATS name uses “Tracking”. CDOP v3.0.0 lists “Trading” in error. The linked Forestry Commission record identifies an owner, so we did not assign it the developer role.</p>
 <p>We mapped the CATS homepage and the verifier’s name and role. The <a href="cats-p160339.html#evidence">published reports</a> provide separate evidence for the methodology version and verified volume.</p>`
     : `<p>The earlier dashboard record showed <strong>Approved</strong>. This v2 record says <strong>Certified</strong>, dated 26 October 2026. CDOP has no exact match for Certified. The registry is labelled Carbono in v2 and the project link points to EcoRegistry.</p>
 <p>We matched the title and project ID and checked the EcoRegistry link. We found one linked issuance for 2018 and no linked unit rows. The dashboard showed 54 issuance rows and 329,767 retired units. The 2018 event names Versa Expertos en Certificación. We kept it separate from ICONTEC and the 2020 period on the <a href="cercarbono-67.html#field-details">dashboard</a>. The v2 response cannot confirm those totals or the 2020 dates.</p>`
 }
 <h3>Which dates came through?</h3>
 ${table(
   ["Verification ID", "Verification period", "Verifier", "Issuance ID", "Issued on"],
   records.issuance.map((i) => {
     const v = records.verification.find(
       (v) => v.cadTrustVerificationId === i.cadTrustVerificationId,
     );
     return [
       v.verificationId,
       v.verificationStartDate + " to " + v.verificationEndDate,
       v.verificationBody,
       i.issuanceId,
       i.issuanceDate,
     ];
   }),
 )}
 <p>The verification periods and issuance dates fit CDOP. The saved verification rows give local IDs and CAD Trust UUIDs. We need to confirm their global scope. CDOP has fields for the report URL and audited quantity, but these rows supply neither. CAD Trust’s field guide marks the location ID as required on issuance, but the observer returned it empty.</p>
 ${evidence(r)}</section>`;
}
function british(r) {
  const q = r.local,
    pc = r.id === "pc";
  return `<section id="${r.id}"><small>UK registry trial · ${q.standard}</small><h2>${escape(q.name)}</h2>
 <p>${link(r.proposed.project[0].projectLink, "UK Land Carbon Registry · " + q.projectId)} · ${escape(q.status)}</p>
 <p>${pc ? "The registry distinguishes restoration validation from earlier validation. Both systems accept “Validated”, but using that label alone would lose the stage." : "Both systems recognise “Validated”. The registry gives a project start date, but that does not tell us when the project was validated."}</p>
 ${table(
   ["What we checked", "UK registry", "CAD Trust v2", "CDOP v3"],
   [
     [
       "Project status",
       q.status,
       pc ? "No exact match" : "Accepted",
       pc ? "No exact match" : "Label fits. Meaning to confirm.",
     ],
     [
       "Project type",
       q.projectType,
       "Needs an agreed category",
       pc ? "Wetland Restoration is broader" : "Afforestation is broader",
     ],
     [
       "Validator",
       q.validator,
       "Absent from the observer’s validation body list",
       "Name and validation role mapped. VVB ID missing.",
     ],
     [
       "Unit type",
       "Pending Issuance Unit (PIU)",
       "PIU is absent from the unit type list",
       "PIU accepted",
     ],
     ["Vintage", q.sample.period, "Requires one year", "Requires one date"],
     [
       "Sample serial range",
       number(q.block.block_start) + " to " + number(q.block.block_end),
       "Serial and endpoints fit",
       "Serial, endpoints and quantity fit",
     ],
   ],
 )}
 <p><strong>${number(q.issued)} issued · ${number(q.activePIU)} active PIUs · 0 active verified units · 0 retired</strong></p>
 <p>The registry forecasts ${number(q.predictedClaimable)} claimable units and a buffer contribution of ${number(q.predictedBuffer)}. It shows ${number(q.activeBuffer)} active buffer units. Forecasts and current holdings are separate measures.</p>
 <p>One sampled block contains ${number(q.sample.quantity)} pending units. Its inclusive range agrees with the reported quantity.</p><code>${escape(q.sample.serial)}</code>
 ${evidence(r)}</section>`;
}
export function renderObserver(report) {
  const { results, observer: base } = report;
  const get = (id) => results.find((x) => x.id === id);
  const missing = results.filter((x) => !x.cdop);
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>CAD Trust v2 and CDOP v3 | Rethink Carbon</title><link rel="icon" href="data:,">
 <style>
 *{box-sizing:border-box}body{margin:0;background:#f3f6f2;color:#14372e;font:16px/1.55 system-ui,sans-serif}main,nav{max-width:1120px;margin:auto;padding:0 22px}header{background:#fff;border-bottom:1px solid #dbe4df}nav{display:flex;align-items:center;gap:12px 22px;flex-wrap:wrap;padding-block:16px}nav a:first-child{margin-right:auto;font-size:21px;font-weight:800;letter-spacing:-1px;text-decoration:none;color:#142921}b{color:#e61134}a{color:#006649;text-underline-offset:4px;font-weight:600}main{padding-block:42px}h1,h2,h3{line-height:1.14;letter-spacing:-.035em;margin:.4em 0}h1{font-size:clamp(32px,5vw,54px);max-width:22em}h2{font-size:clamp(24px,3vw,32px)}h3{margin-top:1.2em}small{color:#18664e;font-weight:700}p{max-width:85ch;color:#34564b}section,.overview{margin:24px 0;padding:clamp(15px,3vw,31px);background:#fff;border:1px solid #d4e2da;border-radius:16px;scroll-margin-top:14px;overflow-wrap:anywhere}section:target{border-color:#087855}.overview{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(245px,100%),1fr));gap:20px;background:#103f33;color:white}.overview a{color:#fff;display:block}.overview span{font-size:15px;color:#d1e7db}.scroll{overflow:auto;margin:16px 0}table{width:100%;font-size:14px;border-collapse:collapse;text-align:left;min-width:500px}th{background:#e9f2ec;color:#174a3b}td,th{padding:10px 12px;border-bottom:1px solid #dee7e1;vertical-align:top;overflow-wrap:anywhere}td:first-child{font-weight:550}details{border-top:1px solid #dce6df;padding:12px 0}summary{cursor:pointer;color:#006649;font-weight:650}pre,code{display:block;background:#eef4ef;padding:14px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;margin-bottom:20px}pre{max-height:500px;overflow:auto}footer{font-size:14px} @media print{details:not([open]),header{display:none}body{background:white}section{break-before:page}.overview,.overview a,.overview span{color:#14372e;background:white}table{min-width:0}}
 #demo th,#demo td{white-space:nowrap}
 #demo tr>:first-child{position:sticky;left:0;background:#e9f2ec}
 #demo td:not(:first-child),#demo th:not(:first-child){text-align:right;font-variant-numeric:tabular-nums}
 [id^="demo-"] details:first-of-type table:not(.cdop-checks){min-width:760px}
 #demo-verra-1582 details:nth-of-type(2) table{min-width:800px}
 .cdop-checks{table-layout:fixed}
 .cdop-checks th:first-child{width:16%}
 .cdop-checks th:nth-child(2){width:22%}
 .cdop-checks th:nth-child(3){width:26%}
 .cdop-checks tr>:nth-child(4){width:9em;white-space:nowrap}
 @media screen and (max-width:920px){
   .cdop-checks,.cdop-checks tbody{display:block;min-width:0}
   .cdop-checks thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
   .cdop-checks tbody tr{display:grid;grid-template-columns:minmax(0,1fr) auto;border-bottom:1px solid #dee7e1;padding-bottom:10px}
   .cdop-checks td{grid-column:1/-1;border:0;padding:6px 10px}
   .cdop-checks td:empty{display:none}
   .cdop-checks td::before{content:attr(data-label);display:block;color:#34564b;font-size:12px;font-weight:600}
   .cdop-checks td:first-child,.cdop-checks td:nth-child(4){background:#e9f2ec;font-weight:600;margin-bottom:4px}
   .cdop-checks td:first-child{grid-area:1/1}
   .cdop-checks tr>td:nth-child(4){grid-area:1/2;width:auto;text-align:right}
 }
 </style></head><body id="top">
 <header><nav><a href="https://cdop.rethinkcarbon.co.uk/">rethink<b>.</b></a><a href="projects.html">12 public projects</a><a href="#demo">Four demo projects</a><a href="#matches">Public search</a><a href="#wcc">Woodland</a><a href="#pc">Peatland</a><a href="#method">How we checked</a></nav></header>
 <main><small>December 2026 · CAD Trust v2.0.2 field guide · CDOP v3.0.0</small>
 <h1>Which records can we carry over to CDOP?</h1>
 <p>The v2 demo covers all four dashboard projects. We matched every serial range in the Verra sample. ACI 1 is listed and has no issuances. We also tested two Scottish projects from the UK Land Carbon Registry.</p>
 <div class="overview"><div><a href="#demo">Four v2 demo records ↓</a><span>Trace Verra’s six retirements and four held ranges.</span></div>
 <div><a href="#matches">Earlier public search ↓</a><span>Two matches in 8,824 records, in Ghana and Colombia.</span></div>
 <div><a href="#uk">UK registry trials ↓</a><span>How should we record pending units without implying verification?</span></div></div>
 ${demo(report.demo)}
 <section id="matches"><small>14 December 2026 · Public observer</small><h2>Which dashboard projects did we find?</h2>
 <p>We checked ${number(report.count)} unique project IDs across ${Object.keys(report.registries).length} registry labels. None of the dashboard UUIDs opened a v2 record. We matched local IDs and project names together and checked the registry context.</p>
 ${table(
   ["Dashboard project", "v2 observer", "Comparison"],
   [
     ["CATS P160339", "Ghana Cocoa Forest REDD+ Program", "Matched by title and ID"],
     ["Cercarbono 67", "Proyecto REDD+ Zona Isana y Surubi", "Matched by title, ID and link"],
     [
       "Asia Carbon Institute 1",
       "ID 1 belongs to a different CDM project",
       "No public match on 14 December",
     ],
     ["Verra 1582", "ID 1582 belongs to a different CDM project", "No public match on 14 December"],
   ],
 )}
 <p>This public observer did not list ACI or Verra under those names. We used the <a href="#demo">later demo export</a> for both projects.</p>
 ${fold(
   "Project identifiers and excluded matches",
   table(
     ["Project", "Dashboard UUID", "Matched v2 UUID"],
     results
       .filter((r) => r.search)
       .map((r) => [r.search.title, r.search.dashboardId, r.records?.project[0].cadTrustProjectId]),
   ) + data(missing.map((r) => r.search.candidates)),
 )} </section>
 ${observer(get("cats-p160339"), base)}${observer(get("cercarbono-67"), base)}
 <div id="uk"><h2>Could the UK projects use both formats?</h2>
 <p>These are local trials using public records. Neither project was submitted to CAD Trust. A Pending Issuance Unit (PIU) represents an expected future benefit. CAD Trust’s unit types describe the climate activity, so a separate way to preserve the pending status is needed. Soil Association Certification Ltd was absent from the validation body list we retrieved. We left the status date blank where the registry did not show it.</p></div>
 ${british(get("wcc"))}${british(get("pc"))}
 <section id="method"><h2>How we checked the records</h2>
 <p>For the demo we checked each issuance against its verification and each unit against its issuance. The download uses registry references for those links. We excluded internal identifiers and retained individual serials only for the public Verra sample.</p>
 <p>We read the ${link(base + "project?page=1&limit=1000&columns=cadTrustProjectId,projectId,projectRegistryName,projectName", "public observer index")} in nine pages. We followed project, verification and issuance IDs, and checked the issuing organisations’ unit records. The earlier ${link("https://cdop.rethinkcarbon.co.uk/atlas/cad-trust/comparison.html", "dashboard comparison")} remains separate.</p>
 <p>The UK source includes the project overview, Projects report and one Issuances row per programme. We treated each sample as a pending block and preserved the range. We did not derive a verification, status date or registry entry date from it.</p>
 <p>For the public observer and UK trials we used the ${link(report.schema, "CAD Trust v2.0.2 field definitions")} with the ${link(base + "governance/meta/pickList", "observer’s allowed values")} for local checks on required inputs, formats and categories for the rows shown. These checks cannot prove that a submission would be accepted. We did not create any registry records.</p>
 <p>We checked individual values against the ${link("https://github.com/Carbon-Data-Open-Protocol/Carbon-Data-Open-Protocol/blob/v3.0.0/json_schema/Full_List.schema.json", "CDOP Full List schema")} and ran each partial document through Ajv with format checks. The public extracts lack, for example, required legal attestations and geolocation files. We kept local IDs separate from global identity.</p>
 ${fold(
   "Registry labels returned by the observer",
   table(
     ["Registry label", "Project records"],
     Object.entries(report.registries).map(([k, v]) => [k, number(v)]),
   ),
 )}
 </section><footer>Independent comparison by Rethink Carbon · Registry information via CAD Trust and the UK Land Carbon Registry · <a href="#top">Back to top</a></footer></main></body></html>\n`;
}
