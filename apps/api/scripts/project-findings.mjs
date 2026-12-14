import assert from "node:assert/strict";
import { projectTopics, feedbackId } from "./feedback-projects.mjs";

// The examples below are controlled schema probes. The observations come from
// the frozen comparison and exclude the separate CDM 822 identity candidate.
export function projectReview(study, validators) {
  const { projects } = study;
  assert.equal(projects.length, 12);
  const units = projects.flatMap((c) =>
    c.primary.units.map((u, i) => ({ key: c.key, source: c.primary.raw.unit[i], range: u.range })),
  );
  const groups = (rows) => [...new Set(rows.map((r) => r.key))].sort();
  const zero = units.filter((u) => u.source.unitCount === 0);
  const text = units.filter((u) => u.range === "Text endpoints");
  const dates = projects.filter((p) => p.primary.contracts.Issuances.state === "Pass");
  assert.equal(dates.length, 6);
  assert.deepEqual(dates.map((p) => p.key).sort(), [...projectTopics[0].cases].sort());
  assert(
    dates.every((c) =>
      c.primary.fragment.issuance.issuance.every(
        (i) => Object.keys(i).length === 1 && i.date_of_issuance,
      ),
    ),
  );
  assert.equal(units.length, 115);
  assert(units.every((r) => /^\d{4}$/.test(String(r.source.unitVintageYear))));
  assert.equal(zero.length, 43);
  assert.deepEqual(groups(zero), ["cooking", "icraft"]);
  assert(zero.every((u) => Number(u.source.unitStartBlock) > Number(u.source.unitEndBlock)));
  assert.equal(text.length, 21);
  assert.deepEqual(groups(text), ["baudo", "colorados"]);
  const issuance = (row) => ({ issuance: { issuance: [row] } });
  const block = (start, end, quantity) => ({ block_start: start, block_end: end, quantity });
  const unit = (data, vintage = "2022-01-01") => ({
    unit: { registry_project_id: "example", owner_account_id: "example", ...data },
    vintage: { vintage },
  });
  const details = [
    {
      observation:
        "Six of our project extracts passed the CDOP Issuances check with only the issue dates. We also tried an empty entry and an empty document. Both passed.",
      impact:
        "A reader cannot tell which batch was issued or how many credits it contained. A missing record and a confirmed issuance need to be distinguishable.",
      question:
        "When a publisher reports an issuance, should it include the batch ID, issue date, volume and a link to the verification? A project before its first issuance could omit the section.",
      pod: "Issuances",
      trials: [
        [
          "Batch ID, date and quantity",
          "Accept",
          issuance({
            batch_identifier: "example-1",
            date_of_issuance: "2024-01-01",
            batch_issued_volume: 500,
          }),
          true,
        ],
        [
          "Issue date alone",
          "Reject as incomplete",
          issuance({ date_of_issuance: "2024-01-01" }),
          true,
        ],
        ["An empty issuance entry", "Reject as incomplete", issuance({}), true],
        ["An empty document", "Reject as incomplete", {}, true],
      ],
    },
    {
      observation:
        "Ethiopia’s cooking programme and Uzbekistan’s iCRAFT record 43 zero balances between them. In each one the end number is lower than the start. These could represent exhausted balances.",
      impact:
        "For consecutive credits numbered 10 to 20, there are 11 credits including both ends. CDOP also accepts a claim of 700. Counting an exhausted balance as a live block could misstate holdings.",
      question:
        "Should a live numeric block require the quantity to equal the last number minus the first plus one? How should a registry mark an exhausted balance?",
      pod: "Unit_Description",
      trials: [
        ["10 to 20 · 11 credits", "Accept", unit({ credit_block: [block(10, 20, 11)] }), true],
        ["10 to 20 · 700 credits", "Reject", unit({ credit_block: [block(10, 20, 700)] }), true],
        [
          "1 to 0 · zero credits",
          "Reject as a live block",
          unit({ credit_block: [block(1, 0, 0)] }),
          true,
        ],
      ],
    },
    {
      observation:
        "All 115 unit rows in our CAD Trust sample give a vintage year. CDOP requires a full date, including a month and day.",
      impact:
        "Two publishers could choose different dates for the same vintage. Neither date is supported by a year alone. The dates below are test inputs.",
      question:
        "Could CDOP accept a year, a full date or a period and preserve exactly how much the source tells us?",
      pod: "Unit_Description",
      trials: [
        ["2022", "Accept as a year", unit({}, "2022"), false],
        ["2022-01-01", "Accept if supplied", unit({}, "2022-01-01"), true],
        ["2022-12-31", "Accept if supplied", unit({}, "2022-12-31"), true],
      ],
    },
    {
      observation:
        "We found 21 unit records with text at the start and end of the range. Cuenca Alto Baudo accounts for nine and Carbono 217 in Chile for twelve.",
      impact:
        "CDOP accepts a serial number as text but requires whole numbers for both ends of a block. Stripping the prefix can lose the registry or batch reference. The short codes below illustrate the difference.",
      question:
        "Can we preserve the original start and end identifiers alongside numeric positions where the registry defines them? A text label alone may not tell us how to count the credits.",
      pod: "Unit_Description",
      trials: [
        [
          "Serial number ABC-10",
          "Accept",
          unit({ reference: [{ serial_number: "ABC-10" }] }),
          true,
        ],
        ["10 to 20 · 11 credits", "Accept", unit({ credit_block: [block(10, 20, 11)] }), true],
        [
          "ABC-10 to ABC-20",
          "Preserve as text",
          unit({ credit_block: [block("ABC-10", "ABC-20", 11)] }),
          false,
        ],
      ],
    },
  ];
  return projectTopics.map((topic, i) => {
    const { trials, pod, ...copy } = details[i];
    const tests = trials.map(([label, expected, input, accepted]) => {
      const validate = validators[pod];
      const actual = validate(input);
      assert.equal(actual, accepted, topic.id + " needs reassessment: " + label);
      return {
        label,
        expected,
        pod,
        input,
        accepted: actual,
        errors: (validate.errors ?? []).map((e) => [e.instancePath, e.keyword, e.message]),
      };
    });
    return { ...topic, related: topic.related.map(feedbackId), ...copy, tests };
  });
}
