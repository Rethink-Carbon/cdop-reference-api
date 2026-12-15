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
const table = (heads, rows) =>
  '<div class="scroll"><table><thead><tr>' +
  heads.map((h) => '<th scope="col">' + escape(h) + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map((row) => "<tr>" + row.map((v) => "<td>" + escape(v) + "</td>").join("") + "</tr>")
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
    fold(
      "CDOP field checks",
      "<p>Included values passed their individual checks. We held back values where the meaning is uncertain. Rejected values failed the target field’s own rules. “Not supplied” means the saved source gave no value to test. Matching project statuses are provisional.</p>" +
        table(
          ["Source", "Value", "CDOP field", "Result", "Reason"],
          cdop.checks.map((c) => [c.source, c.value, c.target, c.result, c.note]),
        ),
    ) +
    fold(
      "Why the CDOP document is incomplete",
      "<p>Each row below is a validation message for our partial document. Several messages can stem from one missing record.</p>" +
        table(
          ["Location", "Validation message"],
          cdop.errors.map((e) => [e.path || "Document", e.detail]),
        ),
    ) +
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
function observer(r, base) {
  const { records, id, search } = r;
  const gh = id === "cats-p160339";
  const p = records.project[0];
  return `<section id="${id}"><small>CAD Trust v2 · ${gh ? "CATS P160339 · Ghana" : "Cercarbono 67 · Colombia"}</small>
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
 </style></head><body id="top">
 <header><nav><a href="https://cdop.rethinkcarbon.co.uk/">rethink<b>.</b></a><a href="projects.html">12 public projects</a><a href="#matches">Project search</a><a href="#wcc">Woodland</a><a href="#pc">Peatland</a><a href="#method">How we checked</a></nav></header>
 <main><small>14 December 2026 · CAD Trust v2.0.2 field guide · CDOP v3.0.0</small>
 <h1>Which records can we carry over to CDOP?</h1>
 <p>We found two of our four dashboard projects on CAD Trust’s public v2 observer. We also tried two Scottish projects directly from the UK Land Carbon Registry. All four examples were missing information needed for a complete CDOP document.</p>
 <div class="overview"><div><a href="#cats-p160339">Ghana · CATS P160339 ↓</a><span>The quantities agree. The retirement status needs checking.</span></div>
 <div><a href="#cercarbono-67">Colombia · Cercarbono 67 ↓</a><span>The status differs and we could trace one issuance.</span></div>
 <div><a href="#uk">UK registry trials ↓</a><span>How should we record pending units without implying verification?</span></div></div>
 <section id="matches"><h2>Which dashboard projects did we find?</h2>
 <p>We checked ${number(report.count)} unique project IDs across ${Object.keys(report.registries).length} registry labels. None of the dashboard UUIDs opened a v2 record. We matched local IDs and project names together and checked the registry context.</p>
 ${table(
   ["Dashboard project", "v2 observer", "Comparison"],
   [
     ["CATS P160339", "Ghana Cocoa Forest REDD+ Program", "Matched by title and ID"],
     ["Cercarbono 67", "Proyecto REDD+ Zona Isana y Surubi", "Matched by title, ID and link"],
     ["Asia Carbon Institute 1", "ID 1 belongs to a different CDM project", "No v2 comparison"],
     ["Verra 1582", "ID 1582 belongs to a different CDM project", "No v2 comparison"],
   ],
 )}
 <p>The observer did not list ACI or Verra under those names. It does not establish what other nodes hold. The six Verra retirements remain <a href="https://cdop.rethinkcarbon.co.uk/atlas/cad-trust/verra-1582.html#serials">separate registry evidence</a>.</p>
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
 <p>We read the ${link(base + "project?page=1&limit=1000&columns=cadTrustProjectId,projectId,projectRegistryName,projectName", "public observer index")} in nine pages. We followed project, verification and issuance IDs, and checked the issuing organisations’ unit records. The earlier ${link("https://cdop.rethinkcarbon.co.uk/atlas/cad-trust/comparison.html", "dashboard comparison")} remains separate.</p>
 <p>The UK source includes the project overview, Projects report and one Issuances row per programme. We treated each sample as a pending block and preserved the range. We did not derive a verification, status date or registry entry date from it.</p>
 <p>We used the ${link(report.schema, "CAD Trust v2.0.2 field definitions")} with the ${link(base + "governance/meta/pickList", "observer’s allowed values")} for local checks on required inputs, formats and categories for the rows shown. These checks cannot prove that a submission would be accepted. We did not create any registry records.</p>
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
