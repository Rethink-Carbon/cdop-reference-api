// The examples illustrate the feedback. They are not accounts of real registry incidents.
// Trials use the named audit run, while the other rows explain the published rules.
const trial = (example, expected, test, pod) => ({ example, expected, test, pod });
const match = (example, expected, actual) => ({ example, expected, actual, matches: true });
const gap = (example, expected, actual, acceptedTest) => ({
  example,
  expected,
  actual,
  matches: false,
  acceptedTest,
});

export const explanations = {
  1: {
    title: "How do we identify a project’s design review?",
    problem:
      "An earlier version gave the review number a vague name. A system looking for the validation ID could miss it.",
    example:
      "A woodland project sends its full record to a buyer. The auditor sends just the design review, known as the validation. The buyer needs to recognise the same review in both.",
    rows: [
      match("Full project record", "Identify the design review", "Has a validation ID"),
      match("Review sent separately", "Use the same field", "Uses the same name"),
      trial("Only the old ID field", "Reject", "Replace validation_id with _id"),
    ],
    why: "A buyer could otherwise attach the auditor’s findings to the wrong review.",
    fixed:
      "Both records use the same name for the validation ID. The old field alone fails the check.",
    left: "No further change needed for the name of this field.",
  },
  2: {
    title: "Spaces in field names made data easy to miss",
    problem:
      "Some field names contained spaces where software expected underscores. A tiny difference in spelling can make a field look missing.",
    example:
      "A developer imports a project’s crediting period. The import looks for one exact name to find out how long the project can earn credits.",
    rows: [
      match("Length of the crediting period", "Use underscores between words", "Uses underscores"),
      match("How other benefits are tracked", "Use the same naming rule", "Uses underscores"),
      match("All 18 document types", "No spaces in field names", "No exceptions found"),
    ],
    why: "An import can silently skip a value even when it looks perfectly clear to someone reading the file.",
    fixed: "All the field names we checked follow the same spelling pattern.",
    left: "None for the current release. The check covers new names when we rerun it.",
  },
  3: {
    title: "Where does a group of serial numbers begin?",
    problem:
      "The old rules ran two field names together. That made it unclear where to put the first serial number in a group of credits.",
    example:
      "A registry sends 500 credits as a single range. The buyer needs the first and last numbers to identify the credits.",
    rows: [
      match(
        "Range with a start, end and quantity",
        "Keep all three together",
        "All three belong to the range",
      ),
      trial(
        "Start missing from the project record",
        "Reject",
        "Remove nested block_start",
        "Full_List",
      ),
      trial(
        "Start missing from the credit record",
        "Reject",
        "Remove nested block_start",
        "Unit_Description",
      ),
    ],
    why: "Knowing there are 500 credits is different from knowing which 500 the buyer owns.",
    fixed: "Both documents now require the first number inside each range.",
    left: "The field placement is resolved. This check alone cannot confirm the serials are genuine.",
  },
  4: {
    title: "Do CDOP’s own examples pass its checks?",
    problem: "Some earlier sample files failed the rules they were meant to illustrate.",
    example:
      "A registry developer tries a file supplied by CDOP before connecting their own records. A working example gives them a reliable comparison if their import fails.",
    rows: [
      match("Published full project example", "Accept", "Accepted"),
      match("Published credit example", "Accept", "Accepted"),
      match("All published examples", "All 18 should pass", "18 out of 18 passed"),
    ],
    why: "If the sample itself fails, a developer can spend hours looking for a fault in their own software.",
    fixed:
      "Every v3 sample passed its checks. We also found a definition for every field used in those files.",
    left: "The samples are fixed. We still need real project records to find gaps that tidy examples can hide.",
  },
  5: {
    title: "Can we share a project before it has issued credits?",
    problem:
      "The full CDOP record asks for information a newly registered project may not have yet.",
    example:
      "A peatland project has registered. It has no credits, no credit year and no signed agreement. The registry wants to share what it knows today.",
    rows: [
      match(
        "No record of credits being issued",
        "Allow this section to be absent",
        "Issuance section is optional",
      ),
      gap("No credits or credit year yet", "Allow both to wait", "Both sections are required"),
      trial(
        "No credits, credit year, agreement or assessment of whether carbon finance is needed",
        "Accept",
        "Omit unit, vintage, agreement and additionality before issuance",
      ),
    ],
    why: "A registry may have to delay sharing a genuine project or be tempted to fill in details it cannot substantiate.",
    fixed:
      "The issuance section can be left out. The full record still requires 16 other sections.",
    left: "Which sections apply at registration, which can wait, and how should a project say that no agreement applies?",
  },
  6: {
    title: "The Verified Carbon Standard was misspelled",
    problem:
      "An earlier list misspelled “Verified”. A registry using the correct name could fail a spelling check.",
    example:
      "A Verra project records its standard as Verified Carbon Standard, often shortened to VCS.",
    rows: [
      match("Official name in the list", "Use “Verified”", "Spelled correctly"),
      match("Published example with the correct name", "Accept", "Accepted"),
      trial("Old spelling “Verificed”", "Reject", "Use legacy Verificed spelling"),
    ],
    why: "Two spellings can split projects from one standard into separate groups in a report.",
    fixed: "The list uses “Verified Carbon Standard (VCS)” and the earlier spelling fails.",
    left: "No further spelling change needed.",
  },
  7: {
    title: "Could the instructions for a field be mixed up?",
    problem:
      "Some instructions for software appeared under the wrong heading or used inconsistent capital letters.",
    example:
      "A registry builds a form from CDOP’s instructions. It needs to know whether a value can change, whether it is public and whether it belongs on the form before credits are issued.",
    rows: [
      match("Can someone edit the value?", "An editing rule", "Changeable or fixed"),
      match("Who can see it?", "A visibility rule", "Public or private"),
      match("Include before issuing credits?", "A yes or no answer", "Consistent yes or no values"),
    ],
    why: "A form could show the wrong instructions or miss a privacy label.",
    fixed:
      "Across 816 field entries, these three instructions use the expected words and spelling.",
    left: "This mix-up is resolved. Item 041 covers a different question about which fields are compulsory.",
  },
  8: {
    title: "How do registries describe the same type of project?",
    problem:
      "When anyone could type an activity name, similar projects could end up under different labels.",
    example:
      "Two registries describe tidal energy projects. A researcher wants to find both with one search.",
    rows: [
      match(
        "Tidal project in the published example",
        "Recognise the listed type",
        "Accepts “Tidal”",
      ),
      match("Available project types", "Offer shared choices", "Lists 112 choices"),
      trial("An unlisted project type", "Reject", "Supply a project type outside the list"),
    ],
    why: "Inconsistent labels make it easy to miss projects when comparing totals across registries.",
    fixed:
      "CDOP now provides a list of project types in place of the old free-text activity field.",
    left: "The naming issue is resolved. Whether a particular project is classified correctly still depends on the data supplied.",
  },
  9: {
    title: "The financing form used a different spelling for feasibility",
    problem: "One list used “Feasability” while the project record used “Feasibility”.",
    example:
      "A developer is checking whether a woodland project is viable. Its funding agreement and project record should describe that stage in the same way.",
    rows: [
      trial("Financing stage “Feasibility”", "Accept", "Use correct Feasibility spelling"),
      trial("Old spelling “Feasability”", "Reject", "Use obsolete Feasability"),
      match("Project and financing forms", "Offer the same stage names", "The lists match"),
    ],
    why: "A funder can now group projects by stage without correcting spelling differences first.",
    fixed: "The two lists agree and the misspelling fails the check.",
    left: "No further change needed for this spelling.",
  },
  10: {
    title: "How do we recognise a project that changes registry?",
    problem:
      "Each registry can give a project its own number. The number that should stay with the project across registries can still be blank.",
    example:
      "Imagine a project moves from registry A to registry B. Its local number changes from A-14 to B-82. A buyer needs to know these are two registrations of the same project.",
    rows: [
      match(
        "Different local numbers",
        "Keep each with its registry",
        "Each registration has its own ID",
      ),
      trial("Global project ID left blank", "Reject", "Empty global project ID"),
      gap(
        "A second registry takes over",
        "Know who keeps the global ID unique",
        "No issuing authority specified",
      ),
    ],
    why: "Without a reliable link, someone combining the two registers could count the project twice or lose its earlier history.",
    fixed: "V3 gives the project’s global ID and each registry’s local number separate places.",
    left: "Who assigns the global ID, checks for duplicates and makes sure it follows the project when it moves?",
  },
  11: {
    title: "Can a reference number contain letters or leading zeros?",
    problem:
      "Treating an ID as a number can strip leading zeros and rules out references that contain letters.",
    example:
      "An auditor labels a design review VAL-007. The registry needs to keep every character when it links the review to an estimate.",
    rows: [
      trial("Reference “VAL-007”", "Accept", "Use a lettered validation ID"),
      trial("A number entered as a number", "Reject", "Use an integer validation ID"),
      match(
        "Estimate referring to the review",
        "Point to the validation ID",
        "Names the review it refers to",
      ),
    ],
    why: "Changing 007 to 7 can break a link or match a different reference.",
    fixed: "V3 treats IDs as text. Estimates can refer directly to the review that supports them.",
    left: "The format is resolved. A separate check would be needed to confirm the referenced review exists.",
  },
  12: {
    title: "Are credits being held, deposited or released?",
    problem: "A credit’s status can mix what happened to it with the reason it is waiting.",
    example:
      "A registry puts credits into a shared reserve against future losses. Later it releases some. Other credits might be on hold while a payment clears.",
    rows: [
      match(
        "Into or out of the reserve",
        "Show the direction",
        "Separate “Deposited” and “Released” choices",
      ),
      trial("Old “Deposited Released” label", "Reject", "Use old combined buffer state"),
      gap(
        "On hold awaiting payment",
        "Distinguish the hold from its cause",
        "“Pending Payment” is also a status",
      ),
    ],
    why: "Two registries might report the same hold differently, making it hard to tell which credits can move.",
    fixed: "Deposits and releases now have separate labels. The combined wording fails.",
    left: "How should registries describe a hold, a pending transfer and the reason for each? They can still write the reason in their own words.",
  },
  13: {
    title: "Can a registered project also be inactive?",
    problem:
      "One list describes several things, including registration, activity and authorisation. It doesn’t say which combinations make sense.",
    example:
      "A project stays on the register while fieldwork pauses. The registry wants to show both facts without implying that registration has ended.",
    rows: [
      match("Registration recorded", "Show “Registered”", "The list includes it"),
      gap("Work pauses", "Show activity separately", "“Inactive” shares the same list"),
      gap(
        "Both marked current",
        "Explain when both apply",
        "Accepts both without a rule",
        "Mark both Registered and Inactive as current",
      ),
    ],
    why: "One reader might treat a paused project as deregistered. Another might assume it is still operating.",
    fixed: "V3 can hold both labels, but the original ambiguity remains.",
    left: "Which statuses can apply together? How should a registry record its own wording, activity and authorisation?",
  },
  14: {
    title: "Has a verifier checked the work, or have credits been issued?",
    problem:
      "A verifier can confirm a project’s results before a registry creates any credits. An old status mixed up these two events.",
    example:
      "A verifier signs a report in April. The registry issues the credits in May. Both dates need to keep their own meaning.",
    rows: [
      match(
        "Verifier signs the report",
        "Record the verification separately",
        "Has a verification record",
      ),
      match(
        "Registry creates a batch",
        "Record when credits were issued",
        "Has an issue date and a link to the review",
      ),
      trial("Batch without a review link", "Accept", "Omit verification link on first batch"),
    ],
    why: "A buyer should be able to tell whether there are credits to buy or only a report confirming results.",
    fixed:
      "The old “Verified” issuance status is gone. A batch can refer to its verification by ID.",
    left: "The status issue is resolved. The link is optional, so a batch alone may not identify its report.",
  },
  15: {
    title: "Who changed a status, and when?",
    problem:
      "The registry can say when it last updated a record without saying who made each change or when it took effect.",
    example:
      "A project was put on hold in March and reinstated in May. In June someone corrected a spelling mistake. A buyer asks whether the project was on hold in April.",
    rows: [
      match("Latest edit to the record", "Give the update time", "Has a last updated time"),
      gap("Hold and reinstatement", "Date and order each change", "No timeline for each status"),
      gap(
        "Person or organisation making the change",
        "Identify who did it",
        "No place on the status entry",
      ),
    ],
    why: "The June edit alone cannot tell the buyer what was true in April.",
    fixed:
      "The last update time helps identify records that changed. The history of individual decisions is still missing.",
    left: "How should each change record who made it, when it applied and when it was entered?",
  },
  16: {
    title: "Which dates and serial numbers belong together?",
    problem:
      "Related details sit in separate lists. A record can pass even when one list gains an entry and the others stay the same.",
    example:
      "A registry sends two groups of credits but only one serial reference. The recipient has to work out which credits that reference covers.",
    rows: [
      match("Details of a design review", "Keep them with that review", "Grouped by review"),
      gap(
        "Duplicate one year’s estimate only",
        "Check which period it belongs to",
        "Accepts the extra entry",
        "Duplicate only the first vintage row",
      ),
      gap(
        "Two credit groups with one reference",
        "Make the link clear",
        "Accepts both groups",
        "Add a second credit block without a second reference",
      ),
    ],
    why: "Matching lists by position could assign an estimate to the wrong year or associate the wrong credits with a retirement.",
    fixed: "Each validation now groups its own review details.",
    left: "How should estimates, monitoring periods, credit ranges and retirements point to one another, including when one reference covers several groups?",
  },
  17: {
    title: "Can someone open the project boundary on a map?",
    problem:
      "CDOP can describe a boundary file without telling the recipient where to find it or how to check its contents.",
    example:
      "A woodland developer supplies a file called boundary.geojson. A buyer wants to see if the site overlaps another project.",
    rows: [
      match("Which project owns the file?", "Include the project ID", "Has a project ID"),
      gap(
        "Where is the boundary?",
        "Provide the shape or a download link",
        "Describes the file but supplies neither",
      ),
      gap(
        "Is this the right copy?",
        "Provide a way to verify the contents",
        "No digital fingerprint for the file",
      ),
    ],
    why: "A filename alone won’t let the buyer draw a boundary or check for overlaps.",
    fixed: "The location record now refers to the project and describes the file and shape type.",
    left: "How should someone retrieve and verify the file? How should the record distinguish a file being available from a project being active?",
  },
  18: {
    title: "Can an invalid report link pass the checks?",
    problem:
      "A registry can put ordinary words where the web address of a verification report should go. V3 still accepts the record.",
    example:
      "Imagine a woodland registry sends a buyer a verification report link. We tried a properly formatted address, some plain text and an invalid update time.",
    rows: [
      trial("https://example.com/report.pdf", "Accept", "Supply a correctly formatted report URL"),
      trial("“not a URL” as the report link", "Reject", "Supply a non-URL report"),
      trial("“yesterday” as the update time", "Reject", "Use a malformed update timestamp"),
    ],
    why: "The buyer might only discover the problem when they try to open the report. A format check can catch a badly written address, but it can’t tell whether the report exists.",
    fixed:
      "The registry’s last update time must follow a recognised date and time format. Our check caught “yesterday”.",
    left: "Report links still accept plain text. File creation times lack a format rule too. Which formats should registries use and how should software check them?",
  },
  19: {
    title: "What can a registry leave out of a public record?",
    problem:
      "Some details marked private are also compulsory. A registry may be unable to remove them and still pass the checks.",
    example:
      "A registry wants to publish details of a batch of credits while keeping the owner’s account number private.",
    rows: [
      match("Owner’s account number", "Identify sensitive details", "Marked private"),
      trial("Public credit record without that number", "Accept", "Omit private owner account"),
      gap(
        "Expected credit price",
        "Give a consistent instruction",
        "Label says required, check allows omission",
      ),
    ],
    why: "A publisher needs to know how to protect private information without making the public file unusable.",
    fixed:
      "There are privacy labels, but they do not yet explain how to share a record with private details removed.",
    left: "What can a public file omit or conceal? Could it refer to an account without giving its private number?",
  },
  20: {
    title: "Does every project need a compliance market number?",
    problem:
      "A voluntary project may have no registration in a market where organisations must meet emissions obligations. An earlier rule still asked for a market ID.",
    example:
      "A woodland developer registers a voluntary project. The registry has no compliance market number to supply.",
    rows: [
      match("Leave out the market list", "Accept", "Published example passes"),
      trial("Send an empty market list", "Accept", "Empty compliance list"),
      trial("Supply one market reference", "Accept", "One compliance market ID"),
    ],
    why: "The registry can describe a voluntary project without inventing a number or adding a placeholder.",
    fixed: "The list is optional and it may contain zero entries.",
    left: "No further change needed for projects with no market ID.",
  },
  21: {
    title: "Do the registry, programme and standard belong together?",
    problem:
      "V3 checks names individually, so a record can combine familiar names without showing that the combination makes sense.",
    example:
      "Imagine a project lists the Woodland Carbon Code as its programme and the Verified Carbon Standard as its standard. Both names are recognised. A buyer needs to know how the two relate.",
    rows: [
      match("Project registration", "Identify its programme", "Can refer to a programme ID"),
      match("Woodland Carbon Code and its own standard", "Accept", "Accepted in our UK test"),
      gap(
        "Woodland Carbon Code paired with VCS",
        "Check the combination",
        "Accepts the pair",
        "Pair the Woodland Carbon Code programme with the VCS standard",
      ),
    ],
    why: "Someone could attribute credits to the wrong scheme even though every name is spelled correctly.",
    fixed:
      "Registrations now link to a programme ID. The records describing accreditation use consistent field names.",
    left: "Which combinations are valid, and should CDOP or the registry check them?",
  },
  22: {
    title: "What happens when a programme publishes a new method?",
    problem:
      "CDOP recognises a fixed list of 498 method names. A newly published method can be missing from the list.",
    example:
      "Suppose a woodland programme approves a new way to estimate carbon. We used a made-up name to represent a future release. The registry wants to identify the method and the exact version the project used.",
    rows: [
      match("Existing method", "Give it a code and name", "Provides fields for both"),
      match("Revised method", "Keep the version and dates", "Provides version records and history"),
      trial(
        "Newly approved method, illustrated by “WCC - Future method”",
        "Accept",
        "Supply a new methodology name",
      ),
    ],
    why: "A registry could be ready to share an approved method before CDOP recognises its name.",
    fixed:
      "V3 can carry method codes, dated versions and a history of which method a project used.",
    left: "Who updates the list, and how can registries exchange a new method while they wait for the list to change?",
  },
  23: {
    title: "When was the credit reserve measured?",
    problem:
      "A buffer pool is a reserve of credits set aside to cover losses. CDOP gives totals without a date for those figures.",
    example:
      "A woodland project reports 500 credits deposited in the reserve. A later file says 550. A reviewer wants to match the increase to a batch of credits.",
    rows: [
      match("Credits put into the reserve", "Show the total deposited", "Has a deposit total"),
      gap("Balance at year end", "Show the date it covers", "No date beside the totals"),
      gap(
        "Another 50 credits deposited",
        "Identify the batch they came from",
        "No batch link in the totals",
      ),
    ],
    why: "A reviewer cannot tell from the totals alone when the extra 50 arrived or whether two files cover the same period.",
    fixed:
      "V3 records four totals, including deposits and releases. The timing question remains open.",
    left: "Should each set of totals carry a date, or should the record show each movement with its date and source?",
  },
  24: {
    title: "Can software read the risks a project reports?",
    problem:
      "The guidance describes risk in categories and scores, but the field accepts plain text and rejects a set of separate, named values.",
    example:
      "A woodland project records fire under natural risks and gives it a score of 1. An insurer wants to compare fire scores across sites.",
    rows: [
      trial("Fire score of 1 inside natural risks", "Accept", "Supply a nested risk object"),
      trial("The words “not json”", "Reject", "Supply unstructured text"),
      gap(
        "Find the fire score automatically",
        "Read a named score",
        "No common layout inside the text",
      ),
    ],
    why: "A reviewer may have to read each entry manually before comparing risks.",
    fixed: "There is a place for risk information. It still only checks that the entry is text.",
    left: "How should registries organise and check the categories and scores inside a risk assessment?",
  },
  25: {
    title: "Can UK credits keep their own unit names?",
    problem:
      "Earlier rules left out two UK credit types and combined some other types into a single choice.",
    example:
      "A buyer holds both Woodland Carbon Units and Peatland Carbon Units. The registry needs to label each holding accurately.",
    rows: [
      trial("Woodland Carbon Unit (WCU)", "Accept", "Use WCU"),
      trial("Peatland Carbon Unit (PCU)", "Accept", "Use PCU"),
      trial("Two types in one label, “VER, CER”", "Reject", "Use VER, CER"),
    ],
    why: "The buyer can now separate woodland and peatland credits without relying on a note or a made-up category.",
    fixed:
      "Both UK unit types pass. The previously combined credit types are now separate choices.",
    left: "No further change needed for these unit names.",
  },
  26: {
    title: "Can a spelling mistake slip through?",
    problem:
      "A record can contain an extra field with a misspelled name. The checker may accept the file even if the receiving system ignores that field.",
    example:
      "A registry sends a corrected project name. By mistake, the new name goes in “project_nmae” while the old name stays in “project_name”.",
    rows: [
      match("Correct name field only", "Accept", "Published example passes"),
      trial(
        "Misspelled field instead of the required name",
        "Reject",
        "Replace required project name with typo",
      ),
      gap(
        "Correct field plus a misspelled copy",
        "Flag the unfamiliar spelling",
        "Accepts both fields",
        "Add misspelled project_nmae alongside the required name",
      ),
    ],
    why: "The sender may think the correction went through while the buyer continues to see the old name.",
    fixed:
      "The correct project name is required. Extra fields are still allowed, which can also help registries add local details.",
    left: "Could a stricter check flag likely typos while allowing deliberate additions?",
  },
  27: {
    title: "How does another system keep its copy up to date?",
    problem:
      "CDOP describes project records. It gives limited guidance on how software should request the next set of records or discover changes and deletions.",
    example:
      "A developer downloads a registry in pages of 100 projects. Overnight a project changes and another disappears. The developer needs to update yesterday’s copy.",
    rows: [
      match("A registry record changes", "Know when it changed", "Has a last updated time"),
      gap(
        "More than one page of results",
        "Know how to fetch the next page",
        "No shared paging rule",
      ),
      gap(
        "A project disappears",
        "Receive notice of the deletion",
        "No shared deletion or changes feed",
      ),
    ],
    why: "A service combining several registries could miss updates or keep showing records that have been removed.",
    fixed: "V3 provides a time for the last change in the source registry.",
    left: "Which rules should the registries share for downloads and updates? Our demonstration API shows one possible approach.",
  },
  28: {
    title: "Can UK projects name the calculators they use?",
    problem:
      "A UK project needs to identify both the programme it belongs to and the calculator it used to estimate emissions or removals.",
    example:
      "A developer sends one woodland project and one peatland project. The two use different tools, and the reviewer needs to recognise each one.",
    rows: [
      trial(
        "Woodland Carbon Code with its carbon calculation spreadsheet",
        "Accept",
        "Woodland Carbon Code and calculator",
      ),
      trial(
        "UK Peatland Programme with the Peatland Code emissions calculator",
        "Accept",
        "IUCN UK Peatland Programme and calculator",
      ),
      match(
        "UK standards in the list",
        "Name both codes separately",
        "Woodland and Peatland Code are both listed",
      ),
    ],
    why: "The reviewer can see which tool produced an estimate without guessing from the project name.",
    fixed:
      "Both combinations passed the full project check. We tested the calculators as well as the programme names.",
    left: "The naming issue is resolved. These checks do not assess the calculations themselves.",
  },
  29: {
    title: "Can we record an approval before every detail is known?",
    problem:
      "A credit can have a certification without a decision on whether a particular market will accept it. Some details are compulsory as soon as a record is included.",
    example:
      "A programme awards a label with no expiry date. A market is still considering whether the credits qualify.",
    rows: [
      trial("Certification without a market record", "Accept", "Omit unit compliance"),
      trial("Market record without a certification", "Accept", "Omit unit accreditation"),
      trial(
        "Both records, but no expiry or potential eligibility decision",
        "Accept",
        "Omit expiry and potential eligibility",
      ),
    ],
    why: "A registry could have to leave out useful information because it cannot give a date or a decision that doesn’t exist.",
    fixed: "Accreditation and market eligibility can now be sent independently.",
    left: "How should a registry distinguish an approval that never expires from an expiry date it doesn’t know? How should it show an undecided application?",
  },
  30: {
    title: "Does each field number mean just one thing?",
    problem:
      "CDOP gives fields reference numbers so systems can recognise them across documents. Earlier drafts reused some numbers for different information.",
    example:
      "A developer builds a lookup list for an import. If one number meant both a report date and a project name, the software could put a date in the wrong place.",
    rows: [
      match("Different field locations", "One number for each", "408 locations and 408 numbers"),
      match("Check for reused numbers", "No conflicts", "None found"),
      match("Recorded location of each field", "Agree with the actual location", "All matched"),
    ],
    why: "A reference number is only useful if two systems can look it up and agree on its meaning.",
    fixed: "We found no conflicting field numbers across the 18 published documents.",
    left: "No current conflict. The same check can catch a reused number in a later release.",
  },
  31: {
    title: "Which project does a separately sent report belong to?",
    problem:
      "A registry or audit file can arrive on its own without a reliable project number to link it back to the right project.",
    example:
      "An auditor sends two reports for neighbouring woodland projects with similar names. The recipient needs to match them without guessing from the filenames.",
    rows: [
      trial("Registry file with both project IDs removed", "Reject", "Remove both project IDs"),
      gap(
        "Design review sent on its own",
        "Identify the project directly",
        "No project ID field in that section",
      ),
      gap(
        "Verification sent on its own",
        "Identify the project directly",
        "No project ID field in that section",
      ),
    ],
    why: "A review may have its own unique number and still leave the recipient unsure which project it covers.",
    fixed: "The registry document now has places for project IDs, but neither is compulsory.",
    left: "What link should every separately shared document carry so that a recipient can find its project?",
  },
  32: {
    title: "Can we identify the registry and programme consistently?",
    problem:
      "Earlier rules mixed numbers and text for identifiers and left room for different spellings of registry names.",
    example:
      "A developer combines registration details with a list of programmes. Both files need to use the same reference for the same organisation.",
    rows: [
      match(
        "Names across the different forms",
        "Offer matching choices",
        "Both sets of lists agree",
      ),
      trial("Registry name outside the list", "Reject", "Unknown registration name"),
      trial("Registry ID supplied as a number", "Reject", "Integer registry ID"),
    ],
    why: "A numeric ID can lose its leading zeros. Different names can also make one registry look like two.",
    fixed:
      "Registrations now refer to registry and programme IDs as text and use matching name lists.",
    left: "The naming and ID formats are resolved. Item 021 covers whether particular combinations belong together.",
  },
  33: {
    title: "Can a project leave a registry before it joins?",
    problem:
      "V3 records registration dates and whether a registration is current. It can still accept a history that is empty or out of order.",
    example:
      "A project joins a registry in 2023. A typing error says it left in 1900. Someone tracing the project’s move to another registry needs to spot the mistake.",
    rows: [
      trial("Exit in 1900, registration in 2023", "Reject", "Exit before registration"),
      gap(
        "Two registrations marked current",
        "Check when overlap is allowed",
        "Accepts both",
        "Two current registrations",
      ),
      gap(
        "No registrations in the history",
        "Check whether a record is needed",
        "Accepts an empty list",
        "Empty registrations",
      ),
    ],
    why: "A buyer tracing an older batch could be unsure which registry was responsible when the credits were issued.",
    fixed: "V3 provides dates, a current marker and a last update time for the registry record.",
    left: "How should dates be checked? When can registrations overlap, and which registration does each status change belong to?",
  },
  34: {
    title: "Can we keep each audit’s details together?",
    problem:
      "Earlier records kept related details in separate lists. It was hard to tell which date, report and reviewer belonged to the same check.",
    example:
      "A project has one review of its design and two later checks of its results. A buyer wants the report for the second check.",
    rows: [
      match(
        "A review with its report and date",
        "Keep them under the same review",
        "Groups them together",
      ),
      trial("Design review without its ID", "Reject", "Remove validation event ID"),
      trial("Verification without its ID", "Reject", "Remove verification event ID"),
    ],
    why: "A buyer can follow a specific review without assuming that the second date always goes with the second report.",
    fixed:
      "Each validation or verification needs its own ID and can carry its own dates, reviewer references, reports and status.",
    left: "The grouping issue is resolved. Item 040 explains why duplicate review IDs are a separate concern.",
  },
  35: {
    title: "What if the audit hasn’t finished yet?",
    problem:
      "A registry can say that a review is still in progress, but it can’t always submit the record without the final results.",
    example:
      "A verifier has begun checking a woodland project. Nobody knows the final quantity of carbon removed, and the verifier hasn’t issued a report.",
    rows: [
      match("Published review with its final results", "Accept", "Accepted"),
      trial(
        "Planned design review without a final date",
        "Accept",
        "Planned validation without final date",
      ),
      trial(
        "Ongoing verification without a final date, quantity or report link",
        "Accept",
        "Pending audit without final date, quantity or report",
      ),
    ],
    why: "The registry might have to hide work in progress or enter placeholder results that somebody could mistake for real figures.",
    fixed:
      "The status list recognises pending work. The rules still ask for the final results in those cases.",
    left: "Which details should be compulsory while a review is under way, and which should become compulsory only when it finishes?",
  },
  36: {
    title: "How can a review have a final report and still say “Not started”?",
    problem:
      "Different parts of the record describe the progress of a design review. They can disagree without triggering an error.",
    example:
      "An auditor issues the final report. The registry updates the list of completed stages but leaves the current status as “Not started”.",
    rows: [
      match("Completed review with final report", "Accept", "Published example passes"),
      trial(
        "Final report issued and current status “Not started”",
        "Reject",
        "Final report issued but status Not started",
      ),
      gap(
        "Two progress indicators disagree",
        "Say which one to trust",
        "No rule resolves the conflict",
      ),
    ],
    why: "One dashboard could show the review as finished while another shows that work has yet to begin.",
    fixed:
      "V3 records whether the review is planned, its stages and its current status. The conflict between them remains possible.",
    left: "Which field should a reader rely on? Could the checks flag combinations that contradict each other?",
  },
  37: {
    title: "Does the same detail have the same name in every document?",
    problem:
      "Some details appeared under different names or numbers in different documents, making them look like separate facts.",
    example:
      "A registry receives the full project file and a separate verification report. The importer needs to recognise the same verification date in both.",
    rows: [
      match("Type of design review", "Use one set of choices", "The lists agree"),
      match("Date of verification", "Use one field number", "Both use 298"),
      match("Link to the verification report", "Use one field number", "Both use 303"),
    ],
    why: "A system can update one date or report link instead of creating a duplicate every time a different file arrives.",
    fixed:
      "The details we checked now have consistent names, locations and numbers across documents.",
    left: "No duplicate remains among the fields reviewed. A deduction for one audit and a project’s total reserve are separate figures.",
  },
  38: {
    title: "Can an auditor describe exactly what they’re approved to check?",
    problem:
      "The list of work an auditor can record includes broad categories. It leaves out some specific activities used by land projects.",
    example:
      "A developer wants to know whether an auditor is approved for peatland restoration. A broad wetlands category may leave that question unanswered.",
    rows: [
      trial("Peatland restoration", "Accept", "Peatland restoration"),
      trial("Improved forest management", "Accept", "Improved forest management"),
      trial("Other engineered removals", "Accept", "Other engineered removals"),
    ],
    why: "A project owner may need to ask the auditor for more evidence before deciding if their approval covers the work.",
    fixed:
      "V3 offers broader forestry, wetland and engineered removal categories. The list is optional.",
    left: "Which activities do the broad categories cover? Would codes from the individual programmes express the approvals more precisely?",
  },
  39: {
    title: "Why ask for an issuer when there’s no digital proof?",
    problem:
      "V3 can demand an issuer’s ID even when a verifier has supplied no digital proof or signature. A blank ID can still pass.",
    example:
      "A verifier sends a conventional report without a digital credential. The registry has no credential issuer to name.",
    rows: [
      match("Digital proof with an issuer ID", "Accept", "Published example passes"),
      trial("No digital proof, signature or issuer", "Accept", "Omit all credential fields"),
      trial("Proof supplied with an empty issuer ID", "Reject", "Use blank credential issuer"),
    ],
    why: "An honest omission fails, while an empty answer can give the impression that the record is complete.",
    fixed:
      "The published version still requires the issuer field. The earlier draft’s improvement didn’t carry through.",
    left: "When should an issuer ID be required? If there is a credential, how should a missing or unknown issuer be recorded?",
  },
  40: {
    title: "Do the reported quantities and dates make sense?",
    problem:
      "An entry can use the right kind of value, such as a number or a date, and still describe something that needs investigating.",
    example:
      "A verifier reports carbon removed during 2023. We changed one detail at a time to see what the receiving system would catch.",
    rows: [
      trial("Verified removal of −1 tonne", "Reject", "Negative quantity"),
      trial("Uncertainty deduction of 101%", "Reject", "Uncertainty of 101 percent"),
      trial("End date before the start date", "Reject", "End before start"),
    ],
    why: "A buyer or analyst could use an implausible quantity in a total. A repeated review number could also lead to double counting.",
    fixed:
      "V3 groups figures with their verification and explains that uncertainty is a percentage.",
    left: "Which checks belong in CDOP and which should registries run? A duplicate review ID and a carbon removal measured in megawatt-hours also passed.",
  },
  41: {
    title: "Why does a field marked optional stop a file from passing?",
    problem:
      "The instructions people read and the rules software applies disagree for 16 fields in the full project record.",
    example:
      "A developer follows a label saying a project ID is optional in the section explaining why carbon finance is needed. Leaving it out breaks the software’s rule.",
    rows: [
      gap("Project ID in that section", "Optional according to the label", "Software requires it"),
      gap(
        "Expected price per credit",
        "Required according to the label",
        "Software allows omission",
      ),
      gap("Method name", "Required according to the label", "Software allows omission"),
    ],
    why: "Two developers can follow the same release and build forms that disagree about which boxes have to be filled in.",
    fixed:
      "V3 restored missing instructions and fixed the original discrepancy about marking a status as current.",
    left: "Which rule is correct for each of the 16 fields? Could the labels and software checks be compared automatically before publication?",
  },
  42: {
    title: "Does a claim about additionality have evidence behind it?",
    problem:
      "Additionality asks whether the climate benefit would have happened anyway. A record can state a conclusion without including the evidence behind it.",
    example:
      "A developer says a project would not be financially viable without carbon credits. A reviewer wants to see the calculations supporting that claim.",
    rows: [
      trial("Project ID alone", "Reject", "Only project ID"),
      trial(
        "Claim that the project goes beyond legal requirements, without documents",
        "Reject",
        "Regulatory claim without supporting documentation",
      ),
      trial(
        "Financial comparison without calculations",
        "Reject",
        "Financial benchmark without calculations",
      ),
    ],
    why: "A file can pass the data checks while a reviewer still lacks the evidence needed to assess the claim.",
    fixed:
      "V3 asks for the approach, an explanation and a conclusion. A project ID on its own fails.",
    left: "What evidence should accompany each approach, and who assesses it? A blank project ID also passed when the other required answers were present.",
  },
};
